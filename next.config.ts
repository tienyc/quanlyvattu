import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Explicitly disable Turbopack by omitting --turbo flag AND ensuring webpack is used
  // This is a workaround for Rust-based path parsing issues with Vietnamese characters
  webpack: (config) => {
    return config;
  },
  experimental: {},
};

export default nextConfig;
