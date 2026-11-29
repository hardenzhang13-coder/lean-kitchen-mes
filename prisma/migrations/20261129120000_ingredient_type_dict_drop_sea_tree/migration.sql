-- 2026-11-29 香料模块 + 三域分类管理（批1）
-- 1) 新建原材料类型字典表（「类型就是分类」：调味品分类/香料分类均为单层类型字典）
CREATE TABLE `ingredient_type_dicts` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `domain` VARCHAR(10) NOT NULL,
    `name` VARCHAR(20) NOT NULL,
    `description` VARCHAR(191) NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `sort_order` INTEGER NOT NULL DEFAULT 0,

    UNIQUE INDEX `ingredient_type_dicts_name_key`(`name`),
    INDEX `ingredient_type_dicts_domain_sort_order_idx`(`domain`, `sort_order`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- 2) 清理 2026-11-28 建错方向的调味品分类树（domain='seasoning' 的 SEA 树，业务改口「类型就是分类」）
-- 2a. 防御置空：业务表对 seasoning 域分类的弱引用（预期 0 行，生产部署前只读盘点确认）
UPDATE `ingredients`
SET `l2_code` = NULL
WHERE `l2_code` IN (
    SELECT `code` FROM (SELECT `code` FROM `ingredient_categories_l2` WHERE `domain` = 'seasoning') AS t
);
UPDATE `ingredients`
SET `l3_code` = NULL
WHERE `l3_code` IN (
    SELECT `code` FROM (SELECT `code` FROM `ingredient_categories_l3` WHERE `domain` = 'seasoning') AS t2
);
UPDATE `net_ingredients`
SET `l3_code` = NULL
WHERE `l3_code` IN (
    SELECT `code` FROM (SELECT `code` FROM `ingredient_categories_l3` WHERE `domain` = 'seasoning') AS t3
);

-- 2b. 显式按 L3 → L2 → L1 删除（不依赖外键级联顺序）
DELETE FROM `ingredient_categories_l3` WHERE `domain` = 'seasoning';
DELETE FROM `ingredient_categories_l2` WHERE `domain` = 'seasoning';
DELETE FROM `ingredient_categories_l1` WHERE `domain` = 'seasoning';
