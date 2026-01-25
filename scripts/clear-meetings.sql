-- Clear all meetings and related data (while keeping users)
-- Use with: npx prisma db execute --file scripts/clear-meetings.sql

DELETE FROM Embedding;
DELETE FROM ShareLink;
DELETE FROM ActionItem;
DELETE FROM Artifact;
DELETE FROM Meeting;

-- Optionally reset OneOnOneProfile as well
-- DELETE FROM OneOnOneProfile;
