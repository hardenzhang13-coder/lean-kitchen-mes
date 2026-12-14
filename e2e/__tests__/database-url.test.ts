import { requireE2eDatabaseUrl } from "../database-url";

describe("E2E 数据库护栏", () => {
  it("接受名称包含 e2e 或 test 的 MySQL 数据库", () => {
    expect(requireE2eDatabaseUrl("mysql://u:p@127.0.0.1:3306/lean_kms_e2e")).toBe(
      "mysql://u:p@127.0.0.1:3306/lean_kms_e2e"
    );
    expect(requireE2eDatabaseUrl("mysql://u:p@127.0.0.1:3306/ci_test")).toBe(
      "mysql://u:p@127.0.0.1:3306/ci_test"
    );
  });

  it("拒绝缺失连接和业务数据库名称", () => {
    expect(() => requireE2eDatabaseUrl("")).toThrow("必须设置 E2E_DATABASE_URL");
    expect(() => requireE2eDatabaseUrl("mysql://u:p@127.0.0.1:3306/lean_kms")).toThrow(
      "独立 MySQL 数据库"
    );
  });

  it("拒绝非 MySQL 连接", () => {
    expect(() => requireE2eDatabaseUrl("postgresql://u:p@127.0.0.1:5432/lean_kms_e2e")).toThrow(
      "独立 MySQL 数据库"
    );
  });
});
