import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  agentRules: false,
  devIndicators: false,
  outputFileTracingIncludes: { "/api/try-on": ["./public/catalog/*.svg", "./public/catalog/crema/*.webp"] },
};

export default nextConfig;
