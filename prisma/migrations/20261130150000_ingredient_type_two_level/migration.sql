-- 调味品/香料分类由单层类型升级为稳定的一级 + 二级分类。
-- 迁移策略：
-- 1. 现有五类迁入一级表；
-- 2. 每个一级自动创建系统“未细分”二级；
-- 3. 现有原料/产物按旧字符串迁入对应“未细分”；
-- 4. 旧 ingredient_type_dicts / seasoning_type / product_type 暂保留一个发布周期，
--    新代码以 ingredient_type_id / product_type_id 为唯一权威来源。

CREATE TABLE `ingredient_type_l1s` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `domain` VARCHAR(10) NOT NULL,
    `name` VARCHAR(50) NOT NULL,
    `description` VARCHAR(191) NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `sort_order` INTEGER NOT NULL DEFAULT 0,

    UNIQUE INDEX `ingredient_type_l1s_domain_name_key`(`domain`, `name`),
    INDEX `ingredient_type_l1s_domain_sort_order_idx`(`domain`, `sort_order`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `ingredient_type_l2s` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `parent_id` INTEGER NOT NULL,
    `name` VARCHAR(50) NOT NULL,
    `description` VARCHAR(191) NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `is_system` BOOLEAN NOT NULL DEFAULT false,
    `sort_order` INTEGER NOT NULL DEFAULT 0,

    UNIQUE INDEX `ingredient_type_l2s_parent_id_name_key`(`parent_id`, `name`),
    INDEX `ingredient_type_l2s_parent_id_sort_order_idx`(`parent_id`, `sort_order`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `ingredient_type_l2s`
    ADD CONSTRAINT `ingredient_type_l2s_parent_id_fkey`
    FOREIGN KEY (`parent_id`) REFERENCES `ingredient_type_l1s`(`id`)
    ON DELETE CASCADE ON UPDATE CASCADE;

INSERT INTO `ingredient_type_l1s`
    (`domain`, `name`, `description`, `is_active`, `sort_order`)
SELECT
    `domain`, `name`, `description`, `is_active`, `sort_order`
FROM `ingredient_type_dicts`
ORDER BY `domain`, `sort_order`, `id`;

INSERT INTO `ingredient_type_l2s`
    (`parent_id`, `name`, `description`, `is_active`, `is_system`, `sort_order`)
SELECT
    `id`,
    '未细分',
    '历史数据迁移占位；请尽快归入正式二级分类',
    true,
    true,
    2147483647
FROM `ingredient_type_l1s`;

ALTER TABLE `ingredients`
    ADD COLUMN `ingredient_type_id` INTEGER NULL,
    ADD INDEX `ingredients_ingredient_type_id_idx`(`ingredient_type_id`);

ALTER TABLE `standard_seasonings`
    ADD COLUMN `product_type_id` INTEGER NULL,
    ADD INDEX `standard_seasonings_product_type_id_idx`(`product_type_id`);

-- 现有调味品/香料原料迁入其一级下的系统“未细分”。
UPDATE `ingredients` `i`
JOIN `ingredient_type_l2s` `l2`
    ON `l2`.`name` = '未细分' AND `l2`.`is_system` = true
JOIN `ingredient_type_l1s` `l1`
    ON `l1`.`id` = `l2`.`parent_id`
   AND `l1`.`domain` = `i`.`kind`
   AND `l1`.`name` = `i`.`seasoning_type`
SET `i`.`ingredient_type_id` = `l2`.`id`
WHERE `i`.`seasoning_type` IS NOT NULL
  AND `i`.`kind` IN ('seasoning', 'spice');

-- 有来源的产物直接继承来源原料的二级分类。
UPDATE `standard_seasonings` `p`
JOIN `ingredients` `i`
    ON `i`.`id` = `p`.`source_ingredient_id`
SET `p`.`product_type_id` = `i`.`ingredient_type_id`
WHERE `p`.`product_type_id` IS NULL
  AND `i`.`ingredient_type_id` IS NOT NULL;

-- 无来源或来源异常的历史产物按旧 product_type 映射到对应一级下的“未细分”。
UPDATE `standard_seasonings` `p`
JOIN `ingredient_type_l2s` `l2`
    ON `l2`.`name` = '未细分' AND `l2`.`is_system` = true
JOIN `ingredient_type_l1s` `l1`
    ON `l1`.`id` = `l2`.`parent_id`
   AND `l1`.`name` = `p`.`product_type`
SET `p`.`product_type_id` = `l2`.`id`
WHERE `p`.`product_type_id` IS NULL;

ALTER TABLE `ingredients`
    ADD CONSTRAINT `ingredients_ingredient_type_id_fkey`
    FOREIGN KEY (`ingredient_type_id`) REFERENCES `ingredient_type_l2s`(`id`)
    ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `standard_seasonings`
    ADD CONSTRAINT `standard_seasonings_product_type_id_fkey`
    FOREIGN KEY (`product_type_id`) REFERENCES `ingredient_type_l2s`(`id`)
    ON DELETE SET NULL ON UPDATE CASCADE;

-- 回滚口径：先撤销两个新外键与新增列，再删除两张新分类表；
-- 旧 ingredient_type_dicts 与旧字符串列在本次迁移中保留，可恢复旧版代码。
