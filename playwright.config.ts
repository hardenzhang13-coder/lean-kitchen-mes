import { existsSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";
import { requireE2eDatabaseUrl } from "./e2e/database-url";

const e2eDatabaseUrl = requireE2eDatabaseUrl();
if (!existsSync(".next/BUILD_ID")) {
  throw new Error("未找到生产构建，请先执行 npm run build。");
}

export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/*.spec.ts",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: "http://127.0.0.1:3100",
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "off",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    command: "npm run start -- --hostname 127.0.0.1 --port 3100",
    url: "http://127.0.0.1:3100/login",
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      DATABASE_URL: e2eDatabaseUrl,
      SESSION_SECRET: "e2e-only-session-secret-not-for-production",
      QWEN_API_KEY: "e2e-placeholder",
      QWEN_BASE_URL: "https://dashscope.aliyuncs.com/compatible-mode/v1",
      QWEN_MODEL: "qwen-vl-max",
      CLOUDINARY_CLOUD_NAME: "e2e-placeholder",
      CLOUDINARY_UPLOAD_PRESET: "e2e-placeholder",
      NEXT_TELEMETRY_DISABLED: "1",
    },
  },
});
