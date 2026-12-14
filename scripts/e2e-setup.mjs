import { spawnSync } from "node:child_process";

function requireE2eDatabaseUrl(value) {
  if (!value) {
    throw new Error("必须设置 E2E_DATABASE_URL；脚本不会使用 DATABASE_URL 作为回退。");
  }
  const url = new URL(value);
  const databaseName = decodeURIComponent(url.pathname.replace(/^\//, ""));
  if (url.protocol !== "mysql:" || !/(?:^|[_-])(?:e2e|test)(?:[_-]|$)/i.test(databaseName)) {
    throw new Error("E2E_DATABASE_URL 必须指向名称包含 e2e 或 test 的独立 MySQL 数据库。");
  }
  return value;
}

const databaseUrl = requireE2eDatabaseUrl(process.env.E2E_DATABASE_URL);
const env = {
  ...process.env,
  DATABASE_URL: databaseUrl,
  INITIAL_ADMIN_USERNAME: "e2e-admin",
  INITIAL_ADMIN_PASSWORD: "e2e-password-2026",
  INITIAL_ADMIN_NAME: "E2E 管理员",
};

for (const [command, args] of [
  ["prisma", ["migrate", "deploy"]],
  ["tsx", ["prisma/seed.ts"]],
]) {
  const result = spawnSync(
    process.platform === "win32" ? "cmd.exe" : command,
    process.platform === "win32" ? ["/d", "/s", "/c", `${command} ${args.join(" ")}`] : args,
    {
      cwd: process.cwd(),
      env,
      stdio: "inherit",
    }
  );
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`E2E 初始化失败：${command} ${args.join(" ")}`);
  }
}
