import type { NextConfig } from "next";

const isGithubPages = process.env.GITHUB_ACTIONS === "true";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  output: "export",
  trailingSlash: true,
  images: {
    unoptimized: true,
  },
  basePath: isGithubPages ? "/tape-cipher" : "",
  assetPrefix: isGithubPages ? "/tape-cipher/" : undefined,
};

export default nextConfig;
