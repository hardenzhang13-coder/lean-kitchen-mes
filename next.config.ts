import type { NextConfig } from "next";
import { checkRequiredEnvVars } from "@/lib/server/env-check-node";

// 构建阶段强制检测关键环境变量
checkRequiredEnvVars();

const nextConfig: NextConfig = {
  output: "standalone",
  transpilePackages: ["jose"],
  poweredByHeader: false,
  typescript: {
    // CI 已对同一提交执行 tsc；服务器镜像构建跳过重复检查，避免低配主机长时间换页。
    ignoreBuildErrors: process.env.NEXT_BUILD_SKIP_TYPECHECK === "1",
  },
  async redirects() {
    return [
      { source: "/dictionaries", destination: "/settings", permanent: true },
      { source: "/dictionaries/:path*", destination: "/settings/:path*", permanent: true },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(self), microphone=(), geolocation=()",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
