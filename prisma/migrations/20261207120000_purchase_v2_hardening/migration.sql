-- AddSnapshot: preserve the store name used by historical purchase orders.
ALTER TABLE `purchase_orders`
    ADD COLUMN `store_name` VARCHAR(100) NULL;

UPDATE `purchase_orders` AS `po`
INNER JOIN `stores` AS `s` ON `s`.`id` = `po`.`store_id`
SET `po`.`store_name` = `s`.`name`
WHERE `po`.`store_name` IS NULL;

ALTER TABLE `purchase_orders`
    MODIFY COLUMN `store_name` VARCHAR(100) NOT NULL;

-- CreateTable: immutable purchase order revision snapshots.
CREATE TABLE `purchase_order_revisions` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `order_id` INTEGER NOT NULL,
    `version` INTEGER NOT NULL,
    `action` VARCHAR(20) NOT NULL,
    `snapshot` JSON NOT NULL,
    `actor_user_id` INTEGER NULL,
    `actor_name` VARCHAR(100) NULL,
    `reason` VARCHAR(500) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `purchase_order_revisions_order_id_version_idx`(`order_id`, `version`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `purchase_order_revisions`
    ADD CONSTRAINT `purchase_order_revisions_order_id_fkey`
    FOREIGN KEY (`order_id`) REFERENCES `purchase_orders`(`id`)
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE `purchase_order_revisions`
    ADD CONSTRAINT `purchase_order_revisions_actor_user_id_fkey`
    FOREIGN KEY (`actor_user_id`) REFERENCES `users`(`id`)
    ON DELETE SET NULL ON UPDATE CASCADE;

-- DropTable: attachments were never exposed by the approved purchase scope.
DROP TABLE `purchase_attachments`;
