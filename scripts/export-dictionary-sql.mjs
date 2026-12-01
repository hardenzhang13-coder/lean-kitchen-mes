/* 字典基线导出器：读取本地库字典表，生成初始化 SQL（scripts/dictionary-baseline.sql）。
 *
 * 方案 B「字典即代码」：dictionary-baseline.sql 随仓库版本化，部署时由 deploy 流程
 * 灌入生产库（INSERT IGNORE），仅为新环境补初始字典，绝不覆盖已有记录。
 *
 * ⚠️ 历史教训：曾用 ON DUPLICATE KEY UPDATE 做"对齐"，每次部署都会把生产环境的
 * 分类改名/停用/单位换算系数改回仓库旧值（2026-11-08 生产事故）。如需向已有环境
 * 推送字典变更，请走显式迁移或人工操作，禁止在本文件恢复 upsert。
 *
 * 覆盖范围（只增、不改、不删，不碰用户与业务数据）：
 * - units（计量单位，含 gramsPerUnit 换算系数）
 * - stores（门店）
 *
 * ⚠️ 分类不在此导出（2026-12-01 移除）：食材一二级分类、菜品类别是业务运营
 * 数据（设置页增删改），「INSERT IGNORE + 物理删除」的组合会在每次部署时把
 * 业务删掉的分类原样建回。分类初始化由 prisma/seed.ts 的「仅空表初始化」段承担。
 * 单位保留 INSERT IGNORE：单位无删除入口（只有停用），不存在复活问题。
 *
 * 用法：node scripts/export-dictionary-sql.mjs
 * 本地库结构变更或字典调整后重跑本脚本并提交生成的 SQL。
 */
import "dotenv/config";
import { writeFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";

const prisma = new PrismaClient({ adapter: new PrismaMariaDb(process.env.DATABASE_URL) });

/** SQL 字符串转义：单引号加倍 */
const q = (s) => `'` + String(s ?? "").replace(/'/g, "''") + `'`;

const lines = [];
lines.push("-- 字典基线（由 scripts/export-dictionary-sql.mjs 生成，勿手改）");
lines.push("-- 纯初始化：INSERT IGNORE，已存在的记录一律跳过——生产环境的字典修改（改名/停用/换算系数）不会被部署覆盖");
lines.push("SET NAMES utf8mb4;");
lines.push("");

// 1. 计量单位（唯一键 name）
const units = await prisma.unit.findMany({ orderBy: { id: "asc" } });
lines.push("-- 计量单位");
for (const u of units) {
  lines.push(
    `INSERT IGNORE INTO units (name, category, grams_per_unit, is_active) VALUES (${q(u.name)}, ${q(u.category)}, ${u.gramsPerUnit != null ? Number(u.gramsPerUnit) : "NULL"}, ${u.isActive ? 1 : 0});`
  );
}
lines.push("");

// 2. 门店（系统预置两家，与 prisma/seed.ts 常量一致；不导本地库，避免测试店漏进基线）
lines.push("-- 门店");
for (const s of [
  { code: "ST-0001", name: "新金食堂" },
  { code: "ST-0002", name: "明天吃啥首店" },
]) {
  lines.push(`INSERT IGNORE INTO stores (code, name, created_at, updated_at) VALUES (${q(s.code)}, ${q(s.name)}, NOW(3), NOW(3));`);
}
lines.push("");

const out = "scripts/dictionary-baseline.sql";
writeFileSync(out, lines.join("\n"), "utf-8");
console.log(`已生成 ${out}`);
console.log(`  单位 ${units.length} / 门店 2（系统预置）`);

await prisma.$disconnect();
