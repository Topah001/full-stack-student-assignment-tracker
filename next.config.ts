import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Don't advertise the framework/version to scanners.
  poweredByHeader: false,
};

export default nextConfig;
