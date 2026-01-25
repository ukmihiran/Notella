#!/usr/bin/env python3
"""
Local audio transcription using faster-whisper with optional speaker diarization.

Usage:
    python3 transcribe.py --file audio.mp3 --model medium --device cuda

Output:
    JSON to stdout: {
        "text": "...",
        "textFormatted": "...",
        "language": "en",
        "durationMs": 120500,
        "segments": [{"start": 0.0, "end": 2.5, "text": "...", "speaker": "Speaker 1"}],
        "speakers": ["Speaker 1", "Speaker 2"]
    }

Requirements:
    pip install faster-whisper torch
    
For speaker diarization (optional):
    pip install pyannote.audio
    Set HUGGINGFACE_TOKEN environment variable

Models (ordered by speed/quality tradeoff):
    - tiny: Fastest, least accurate
    - base: Fast, basic accuracy  
    - small: Good balance for quick tests
    - medium: Better accuracy (recommended for 6GB+ VRAM)
    - large-v3: Best accuracy, requires 10GB+ VRAM
"""

import argparse
import json
import sys
import os
import time
import warnings

# Suppress ONNX runtime warnings (common in WSL)
os.environ["ORT_DISABLE_ALL_LOGS"] = "1"
os.environ["ONNXRUNTIME_DISABLE_ALL_DIAGNOSTICS"] = "1"
warnings.filterwarnings("ignore", category=UserWarning)


def is_cuda_available():
    """Check if CUDA is available for GPU acceleration."""
    try:
        import torch
        if torch.cuda.is_available():
            # Get GPU memory to validate it's usable
            device_name = torch.cuda.get_device_name(0)
            vram_gb = torch.cuda.get_device_properties(0).total_memory / (1024**3)
            print(f"CUDA available: {device_name} ({vram_gb:.1f}GB VRAM)", file=sys.stderr)
            return True
        return False
    except ImportError:
        print("PyTorch not installed, falling back to CPU", file=sys.stderr)
        return False
    except Exception as e:
        print(f"CUDA check failed: {e}, falling back to CPU", file=sys.stderr)
        return False


def perform_diarization(audio_path, hf_token):
    """
    Perform speaker diarization using pyannote-audio.
    
    Returns list of speaker segments: [{"start": float, "end": float, "speaker": str}]
    """
    import io
    import contextlib
    
    # We need to suppress stdout completely at the file descriptor level
    # because pyannote's internal libraries print directly to stdout
    old_stdout = sys.stdout
    old_stderr_fd = None
    
    try:
        # Create a null device to redirect stdout
        devnull = open(os.devnull, 'w')
        
        # Save the real stdout file descriptor
        old_stdout_fd = os.dup(1)
        
        # Redirect stdout to /dev/null at file descriptor level
        os.dup2(devnull.fileno(), 1)
        
        try:
            from pyannote.audio import Pipeline
            import torch
        finally:
            # Restore stdout immediately after import
            os.dup2(old_stdout_fd, 1)
            os.close(old_stdout_fd)
            devnull.close()
        
        print("[Diarization] Loading pyannote pipeline...", file=sys.stderr)
        
        # Use GPU if available
        device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
        
        # Redirect stdout again during pipeline loading
        devnull = open(os.devnull, 'w')
        old_stdout_fd = os.dup(1)
        os.dup2(devnull.fileno(), 1)
        
        try:
            pipeline = Pipeline.from_pretrained(
                "pyannote/speaker-diarization-3.1",
                token=hf_token
            )
            pipeline.to(device)
        finally:
            os.dup2(old_stdout_fd, 1)
            os.close(old_stdout_fd)
            devnull.close()
        
        print(f"[Diarization] Running on {device}...", file=sys.stderr)
        diarization = pipeline(audio_path)
        
        # Extract speaker turns
        speaker_segments = []
        unique_speakers = set()
        
        for turn, _, speaker in diarization.itertracks(yield_label=True):
            # Convert SPEAKER_00 to Speaker 1, etc.
            speaker_num = int(speaker.split("_")[1]) + 1
            speaker_label = f"Speaker {speaker_num}"
            unique_speakers.add(speaker_label)
            
            speaker_segments.append({
                "start": round(turn.start, 2),
                "end": round(turn.end, 2),
                "speaker": speaker_label
            })
        
        print(f"[Diarization] Found {len(unique_speakers)} speakers, {len(speaker_segments)} segments", file=sys.stderr)
        
        return speaker_segments, sorted(list(unique_speakers))
        
    except ImportError as e:
        print("[Diarization] pyannote.audio not installed. Run: pip install pyannote.audio", file=sys.stderr)
        return None, []
    except Exception as e:
        error_msg = str(e)
        # Check for gated model access error
        if "403" in error_msg or "gated" in error_msg.lower() or "restricted" in error_msg.lower():
            print("[Diarization] Access denied. Please visit https://hf.co/pyannote/speaker-diarization-3.1 to accept terms.", file=sys.stderr)
        else:
            print(f"[Diarization] Error: {e}", file=sys.stderr)
        return None, []


def assign_speakers_to_segments(transcription_segments, diarization_segments):
    """
    Assign speakers to transcription segments based on overlap with diarization.
    """
    if not diarization_segments:
        return transcription_segments
    
    for trans_seg in transcription_segments:
        trans_start = trans_seg["start"]
        trans_end = trans_seg["end"]
        trans_mid = (trans_start + trans_end) / 2
        
        # Find the speaker active at the midpoint of this transcription segment
        best_speaker = None
        best_overlap = 0
        
        for diar_seg in diarization_segments:
            # Calculate overlap
            overlap_start = max(trans_start, diar_seg["start"])
            overlap_end = min(trans_end, diar_seg["end"])
            overlap = max(0, overlap_end - overlap_start)
            
            if overlap > best_overlap:
                best_overlap = overlap
                best_speaker = diar_seg["speaker"]
        
        if best_speaker:
            trans_seg["speaker"] = best_speaker
        else:
            trans_seg["speaker"] = "Unknown"
    
    return transcription_segments


def format_transcript(segments, pause_threshold=1.0, max_sentences=5):
    """
    Format segments into readable paragraphs.
    
    Args:
        segments: List of segment dicts with start, end, text
        pause_threshold: Seconds of pause to trigger paragraph break
        max_sentences: Max sentences before forcing paragraph break
    
    Returns:
        Formatted text with paragraph breaks
    """
    if not segments:
        return ""
    
    paragraphs = []
    current_paragraph = []
    sentence_count = 0
    last_end = 0
    
    for seg in segments:
        text = seg.get("text", "").strip()
        if not text:
            continue
            
        start = seg.get("start", 0)
        
        # Check for pause
        pause = start - last_end if last_end > 0 else 0
        
        # Count sentences
        sentence_count += text.count('.') + text.count('?') + text.count('!')
        
        # Add to current paragraph
        current_paragraph.append(text)
        
        # Break paragraph on pause or sentence limit
        if pause > pause_threshold or sentence_count >= max_sentences:
            if current_paragraph:
                paragraphs.append(" ".join(current_paragraph))
                current_paragraph = []
                sentence_count = 0
        
        last_end = seg.get("end", start)
    
    if current_paragraph:
        paragraphs.append(" ".join(current_paragraph))
    
    return "\n\n".join(paragraphs)


def main():
    parser = argparse.ArgumentParser(description='Transcribe audio using faster-whisper')
    parser.add_argument('--file', required=True, help='Path to audio file')
    parser.add_argument('--model', default='medium', help='Whisper model size (tiny/base/small/medium/large-v3)')
    parser.add_argument('--device', default='auto', help='Device: cuda, cpu, or auto')
    parser.add_argument('--compute_type', default='auto', help='Compute type: float16, int8, or auto')
    parser.add_argument('--beam_size', type=int, default=5, help='Beam search size (1-10)')
    parser.add_argument('--best_of', type=int, default=5, help='Best of N samples')
    parser.add_argument('--vad_filter', type=lambda x: x.lower() == 'true', default=True, 
                        help='Enable VAD filter (true/false)')
    parser.add_argument('--language', default='', help='Language code (e.g., en) or empty for auto-detect')
    parser.add_argument('--diarize', type=lambda x: x.lower() == 'true', default=False,
                        help='Enable speaker diarization (true/false)')
    parser.add_argument('--hf_token', default='', help='HuggingFace token for diarization')
    args = parser.parse_args()

    # Check if file exists
    if not os.path.exists(args.file):
        print(json.dumps({"error": f"File not found: {args.file}"}))
        sys.exit(1)

    try:
        from faster_whisper import WhisperModel
    except ImportError:
        print(json.dumps({
            "error": "faster-whisper not installed. Run: pip install faster-whisper"
        }))
        sys.exit(1)

    try:
        # Determine device
        if args.device == 'auto':
            device = "cuda" if is_cuda_available() else "cpu"
        else:
            device = args.device
            
        # Determine compute type
        if args.compute_type == 'auto':
            compute_type = "float16" if device == "cuda" else "int8"
        else:
            compute_type = args.compute_type

        start_time = time.time()
        
        # Perform diarization first (if enabled)
        diarization_segments = None
        speakers_list = []
        
        if args.diarize and args.hf_token:
            print("[Transcribe] Speaker diarization enabled", file=sys.stderr)
            diar_start = time.time()
            diarization_segments, speakers_list = perform_diarization(args.file, args.hf_token)
            diar_time = time.time() - diar_start
            print(f"[Diarization] Completed in {diar_time:.1f}s", file=sys.stderr)
        
        print(f"[Transcribe] Loading model '{args.model}' on {device} ({compute_type})...", file=sys.stderr)
        model = WhisperModel(args.model, device=device, compute_type=compute_type)
        
        load_time = time.time() - start_time
        print(f"[Transcribe] Model loaded in {load_time:.1f}s", file=sys.stderr)

        # Prepare transcribe options
        transcribe_opts = {
            "beam_size": args.beam_size,
            "best_of": args.best_of,
            "vad_filter": args.vad_filter,
        }
        
        if args.language:
            transcribe_opts["language"] = args.language
        
        if args.vad_filter:
            # VAD parameters for better segmentation
            transcribe_opts["vad_parameters"] = {
                "min_silence_duration_ms": 500,
                "speech_pad_ms": 200,
            }

        # Transcribe
        print(f"[Transcribe] Transcribing {args.file}...", file=sys.stderr)
        print(f"[Transcribe] Options: beam_size={args.beam_size}, best_of={args.best_of}, vad_filter={args.vad_filter}", file=sys.stderr)
        
        transcribe_start = time.time()
        segments_iter, info = model.transcribe(args.file, **transcribe_opts)

        # Collect all segments
        segments = []
        text_parts = []
        for segment in segments_iter:
            seg_dict = {
                "start": round(segment.start, 2),
                "end": round(segment.end, 2),
                "text": segment.text.strip(),
            }
            segments.append(seg_dict)
            text_parts.append(segment.text.strip())

        transcribe_time = time.time() - transcribe_start
        
        # Assign speakers to segments if diarization was performed
        if diarization_segments:
            segments = assign_speakers_to_segments(segments, diarization_segments)
            print(f"[Transcribe] Assigned speakers to {len(segments)} segments", file=sys.stderr)
        
        total_time = time.time() - start_time
        
        # Raw text (space-joined)
        raw_text = " ".join(text_parts)
        
        # Formatted text (with paragraphs based on pauses)
        formatted_text = format_transcript(segments)

        print(f"[Transcribe] Completed in {transcribe_time:.1f}s (total: {total_time:.1f}s)", file=sys.stderr)
        print(f"[Transcribe] Detected language: {info.language} (prob: {info.language_probability:.2f})", file=sys.stderr)
        print(f"[Transcribe] Audio duration: {info.duration:.1f}s", file=sys.stderr)
        print(f"[Transcribe] Segments: {len(segments)}", file=sys.stderr)

        # Output result as JSON
        result = {
            "text": raw_text,
            "textFormatted": formatted_text,
            "language": info.language,
            "languageProbability": round(info.language_probability, 3),
            "durationMs": int(info.duration * 1000),
            "segments": segments,
            "processingTimeMs": int(total_time * 1000),
        }
        
        # Add speaker info if diarization was performed
        if speakers_list:
            result["speakers"] = speakers_list
            result["speakerCount"] = len(speakers_list)

        print(json.dumps(result))

    except Exception as e:
        import traceback
        print(f"[Transcribe] Error: {e}", file=sys.stderr)
        traceback.print_exc(file=sys.stderr)
        print(json.dumps({"error": str(e)}))
        sys.exit(1)


if __name__ == "__main__":
    main()
