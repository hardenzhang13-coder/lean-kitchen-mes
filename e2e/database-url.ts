export function requireE2eDatabaseUrl(value = process.env.E2E_DATABASE_URL): string {
  if (!value) {
    throw new Error("必须设置 E2E_DATABASE_URL；浏览器测试禁止回退到开发或生产数据库。");
  }
  const url = new URL(value);
  const databaseName = decodeURIComponent(url.pathname.replace(/^\//, ""));
  if (url.protocol !== "mysql:" || !/(?:^|[_-])(?:e2e|test)(?:[_-]|$)/i.test(databaseName)) {
    throw new Error("E2E_DATABASE_URL 必须指向名称包含 e2e 或 test 的独立 MySQL 数据库。");
  }
  return value;
}
