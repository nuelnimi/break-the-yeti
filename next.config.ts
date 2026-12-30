import type { NextConfig } from "next";

// For Cloudflare the pages become plain files in out/ and worker/ answers /api, so the
// Next.js API routes (the only .ts files Next.js would pick up) are left out.
const files: NextConfig = process.env.BUILD_FILES ? { output: "export", pageExtensions: ["tsx"] } : {};

const config: NextConfig = { agentRules: false, poweredByHeader: false, ...files };

export default config;
