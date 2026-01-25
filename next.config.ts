import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    serverActions: {
      bodySizeLimit: '200mb',
    },
    // Allow large file uploads through proxy
    proxyClientMaxBodySize: '200mb',
  },
};

export default nextConfig;
