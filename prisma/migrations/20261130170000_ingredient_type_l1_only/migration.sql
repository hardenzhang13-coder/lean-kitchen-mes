-- 调味品/香料原材料档案只归属一级分类；二级分类仅在转化产物时选择。
-- 1. 新增 ingredient_type_l1_id，并从现有所属二级回填其 parent_id；
-- 2. 同步旧 seasoning_type 名称快照为一级分类名称；
-- 3. 移除原材料到二级分类的旧外键与列。

ALTER TABLE `ingredients`
    ADD COLUMN `ingredient_type_l1_id` INTEGER NULL,
    ADD INDEX `ingredients_ingredient_type_l1_id_idx`(`ingredient_type_l1_id`);

UPDATE `ingredients` `i`
JOIN `ingredient_type_l2s` `l2`
    ON `l2`.`id` = `i`.`ingredient_type_id`
SET `i`.`ingredient_type_l1_id` = `l2`.`parent_id`;

UPDATE `ingredients` `i`
JOIN `ingredient_type_l1s` `l1`
    ON `l1`.`id` = `i`.`ingredient_type_l1_id`
SET `i`.`seasoning_type` = `l1`.`name`
WHERE `i`.`kind` IN ('seasoning', 'spice');

ALTER TABLE `ingredients`
    DROP FOREIGN KEY `ingredients_ingredient_type_id_fkey`;

ALTER TABLE `ingredients`
    DROP INDEX `ingredients_ingredient_type_id_idx`,
    DROP COLUMN `ingredient_type_id`;

ALTER TABLE `ingredients`
    ADD CONSTRAINT `ingredients_ingredient_type_l1_id_fkey`
    FOREIGN KEY (`ingredient_type_l1_id`) REFERENCES `ingredient_type_l1s`(`id`)
    ON DELETE SET NULL ON UPDATE CASCADE;

-- 回滚口径：重新新增二级字段并按 ingredient_type_l1_id + 未细分二级回填；
-- 旧 ingredient_type_dicts 与二级名称快照仍保留一个发布周期。
