-- 调味品/香料分类增加稳定编号，由服务端自动生成。
-- 格式：一级 SEA-01 / SPI-01；二级在父级编号后追加 3 位序号，如 SEA-01-001。

ALTER TABLE `ingredient_type_l1s`
    ADD COLUMN `code` VARCHAR(30) NULL;

UPDATE `ingredient_type_l1s` `l1`
JOIN (
    SELECT
        `id`,
        CONCAT(
            CASE `domain` WHEN 'seasoning' THEN 'SEA' ELSE 'SPI' END,
            '-',
            LPAD(
                ROW_NUMBER() OVER (
                    PARTITION BY `domain`
                    ORDER BY `sort_order`, `id`
                ),
                2,
                '0'
            )
        ) AS `generated_code`
    FROM `ingredient_type_l1s`
) `generated` ON `generated`.`id` = `l1`.`id`
SET `l1`.`code` = `generated`.`generated_code`;

ALTER TABLE `ingredient_type_l1s`
    MODIFY `code` VARCHAR(30) NOT NULL,
    ADD UNIQUE INDEX `ingredient_type_l1s_code_key`(`code`);

ALTER TABLE `ingredient_type_l2s`
    ADD COLUMN `code` VARCHAR(40) NULL;

UPDATE `ingredient_type_l2s` `l2`
JOIN `ingredient_type_l1s` `l1` ON `l1`.`id` = `l2`.`parent_id`
JOIN (
    SELECT
        `id`,
        LPAD(
            ROW_NUMBER() OVER (
                PARTITION BY `parent_id`
                ORDER BY `is_system`, `sort_order`, `id`
            ),
            3,
            '0'
        ) AS `seq`
    FROM `ingredient_type_l2s`
) `generated` ON `generated`.`id` = `l2`.`id`
SET `l2`.`code` = CONCAT(`l1`.`code`, '-', `generated`.`seq`);

ALTER TABLE `ingredient_type_l2s`
    MODIFY `code` VARCHAR(40) NOT NULL,
    ADD UNIQUE INDEX `ingredient_type_l2s_code_key`(`code`);
