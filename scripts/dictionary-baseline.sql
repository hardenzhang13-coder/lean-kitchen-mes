-- 字典基线（由 scripts/export-dictionary-sql.mjs 生成，勿手改）
-- 纯初始化：INSERT IGNORE，已存在的记录一律跳过——生产环境的字典修改（改名/停用/换算系数）不会被部署覆盖
SET NAMES utf8mb4;

-- 计量单位
INSERT IGNORE INTO units (name, category, grams_per_unit, is_active) VALUES ('斤', 'weight', 500, 1);
INSERT IGNORE INTO units (name, category, grams_per_unit, is_active) VALUES ('公斤', 'weight', 1000, 1);
INSERT IGNORE INTO units (name, category, grams_per_unit, is_active) VALUES ('克', 'weight', 1, 1);
INSERT IGNORE INTO units (name, category, grams_per_unit, is_active) VALUES ('升', 'volume', NULL, 1);
INSERT IGNORE INTO units (name, category, grams_per_unit, is_active) VALUES ('毫升', 'volume', NULL, 1);
INSERT IGNORE INTO units (name, category, grams_per_unit, is_active) VALUES ('个', 'count', NULL, 1);
INSERT IGNORE INTO units (name, category, grams_per_unit, is_active) VALUES ('包', 'count', NULL, 1);
INSERT IGNORE INTO units (name, category, grams_per_unit, is_active) VALUES ('瓶', 'count', NULL, 1);
INSERT IGNORE INTO units (name, category, grams_per_unit, is_active) VALUES ('袋', 'count', NULL, 1);
INSERT IGNORE INTO units (name, category, grams_per_unit, is_active) VALUES ('箱', 'count', NULL, 1);
INSERT IGNORE INTO units (name, category, grams_per_unit, is_active) VALUES ('件', 'count', NULL, 1);
INSERT IGNORE INTO units (name, category, grams_per_unit, is_active) VALUES ('条', 'count', NULL, 1);
INSERT IGNORE INTO units (name, category, grams_per_unit, is_active) VALUES ('根', 'count', NULL, 1);
INSERT IGNORE INTO units (name, category, grams_per_unit, is_active) VALUES ('只', 'count', NULL, 1);
INSERT IGNORE INTO units (name, category, grams_per_unit, is_active) VALUES ('把', 'count', NULL, 1);
INSERT IGNORE INTO units (name, category, grams_per_unit, is_active) VALUES ('千克', 'weight', 1000, 1);
INSERT IGNORE INTO units (name, category, grams_per_unit, is_active) VALUES ('两', 'weight', 50, 1);
INSERT IGNORE INTO units (name, category, grams_per_unit, is_active) VALUES ('kg', 'weight', 1000, 1);
INSERT IGNORE INTO units (name, category, grams_per_unit, is_active) VALUES ('g', 'weight', 1, 1);
INSERT IGNORE INTO units (name, category, grams_per_unit, is_active) VALUES ('盒', 'count', NULL, 1);
INSERT IGNORE INTO units (name, category, grams_per_unit, is_active) VALUES ('桶', 'count', NULL, 1);

-- 门店
INSERT IGNORE INTO stores (code, name, created_at, updated_at) VALUES ('ST-0001', '新金食堂', NOW(3), NOW(3))
INSERT IGNORE INTO stores (code, name, created_at, updated_at) VALUES ('ST-0002', '明天吃啥首店', NOW(3), NOW(3))
INSERT IGNORE INTO stores (code, name, created_at, updated_at) VALUES ('ST-0003', '测试店-社区', NOW(3), NOW(3))
