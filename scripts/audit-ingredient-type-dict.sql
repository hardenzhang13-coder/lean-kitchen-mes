-- 2026-11-29 香料模块 + 三域分类管理：部署前生产只读盘点
-- 用途：迁移 20261129120000（建 ingredient_type_dicts + 删除 domain='seasoning' 的 SEA 分类树）
--       执行前的只读影响面确认。全部为 SELECT，不含任何写操作。
-- 用法：mysql --defaults-extra-file=<生产只读凭据> <库名> < scripts/audit-ingredient-type-dict.sql
-- 判据：②③④⑤ 全部为 0 才可放行迁移；① 的 SEA 行数应与迁移 DELETE 的行数一致。

-- ① 分类三表的 domain 分布（food=食材域在用；seasoning=本次待删）
SELECT 'L1' AS 层, domain, COUNT(*) AS 行数 FROM ingredient_categories_l1 GROUP BY domain
UNION ALL
SELECT 'L2', domain, COUNT(*) FROM ingredient_categories_l2 GROUP BY domain
UNION ALL
SELECT 'L3', domain, COUNT(*) FROM ingredient_categories_l3 GROUP BY domain;

-- ② 业务表对 seasoning 域分类的弱引用（迁移内的防御置空 UPDATE 命中行数，预期 0）
SELECT 'ingredients.l2_code' AS 引用点, COUNT(*) AS 行数
FROM ingredients
WHERE l2_code IN (SELECT code FROM ingredient_categories_l2 WHERE domain = 'seasoning')
UNION ALL
SELECT 'ingredients.l3_code', COUNT(*)
FROM ingredients
WHERE l3_code IN (SELECT code FROM ingredient_categories_l3 WHERE domain = 'seasoning')
UNION ALL
SELECT 'net_ingredients.l3_code', COUNT(*)
FROM net_ingredients
WHERE l3_code IN (SELECT code FROM ingredient_categories_l3 WHERE domain = 'seasoning');

-- ③ seasoning 域分类明细（逐行留档：code / name，供归档核对）
SELECT 'L1' AS 层, code, name FROM ingredient_categories_l1 WHERE domain = 'seasoning'
UNION ALL
SELECT 'L2', code, name FROM ingredient_categories_l2 WHERE domain = 'seasoning'
UNION ALL
SELECT 'L3', code, name FROM ingredient_categories_l3 WHERE domain = 'seasoning'
ORDER BY 层, code;

-- ④ 存量档案的类型值分布（确认迁移前后 seasoning_type 语义不冲突）
SELECT kind, IFNULL(seasoning_type, '(NULL)') AS 类型值, COUNT(*) AS 行数
FROM ingredients
WHERE deleted_at IS NULL
GROUP BY kind, seasoning_type
ORDER BY kind, 行数 DESC;

-- ⑤ 调料产物：来源缺失的孤儿行数（汇总归域兜底口径，无来源行归调味品域）
SELECT COUNT(*) AS 产物总数,
       SUM(CASE WHEN source_ingredient_id IS NULL THEN 1 ELSE 0 END) AS 无来源孤儿行,
       SUM(CASE WHEN source_ingredient_id IS NOT NULL THEN 1 ELSE 0 END) AS 有来源行
FROM standard_seasonings
WHERE deleted_at IS NULL;

-- ⑥ 原料库 kind 分布与编号前缀（迁移后新增 kind='spice' 行的前缀应为 SPI-）
SELECT kind, LEFT(code, 4) AS 编号前缀, COUNT(*) AS 行数
FROM ingredients
WHERE deleted_at IS NULL
GROUP BY kind, LEFT(code, 4)
ORDER BY kind, 行数 DESC;

-- ⑦ 类型字典表现状（迁移后应为 5 行：调味品域 3 + 香料域 2；迁移前该表不存在）
SELECT domain, name, is_active, sort_order FROM ingredient_type_dicts ORDER BY domain, sort_order;
