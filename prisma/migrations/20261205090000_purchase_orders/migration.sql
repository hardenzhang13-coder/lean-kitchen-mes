-- CreateTable
CREATE TABLE `purchase_orders` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `code` VARCHAR(40) NOT NULL,
    `purchase_date` DATE NOT NULL,
    `store_id` INTEGER NOT NULL,
    `supplier_id` INTEGER NULL,
    `supplier_name` VARCHAR(100) NOT NULL,
    `document_no` VARCHAR(100) NULL,
    `purchaser_name` VARCHAR(50) NULL,
    `payer_name` VARCHAR(50) NULL,
    `remark` VARCHAR(500) NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT '正常',
    `total_amount` DECIMAL(12, 2) NOT NULL,
    `item_count` INTEGER NOT NULL,
    `version` INTEGER NOT NULL DEFAULT 1,
    `voided_reason` VARCHAR(500) NULL,
    `voided_at` DATETIME(3) NULL,
    `created_by_id` INTEGER NULL,
    `updated_by_id` INTEGER NULL,
    `voided_by_id` INTEGER NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    UNIQUE INDEX `purchase_orders_code_key`(`code`),
    INDEX `purchase_orders_purchase_date_store_id_status_idx`(`purchase_date`, `store_id`, `status`),
    INDEX `purchase_orders_supplier_id_idx`(`supplier_id`),
    INDEX `purchase_orders_deleted_at_idx`(`deleted_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `purchase_order_items` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `order_id` INTEGER NOT NULL,
    `ingredient_id` INTEGER NULL,
    `ingredient_name` VARCHAR(100) NOT NULL,
    `ingredient_kind` VARCHAR(20) NOT NULL,
    `ingredient_category` VARCHAR(100) NULL,
    `brand` VARCHAR(100) NULL,
    `expense_category` VARCHAR(30) NOT NULL,
    `spec` VARCHAR(200) NOT NULL,
    `qty` DECIMAL(12, 3) NOT NULL,
    `purchase_unit` VARCHAR(20) NOT NULL,
    `unit_price` DECIMAL(12, 4) NOT NULL,
    `amount` DECIMAL(12, 2) NOT NULL,
    `stock_unit` VARCHAR(20) NULL,
    `stock_qty_per_purchase` DECIMAL(12, 4) NULL,
    `stock_qty` DECIMAL(12, 3) NULL,
    `grams_per_stock_unit` DECIMAL(12, 2) NULL,
    `total_grams` DECIMAL(14, 2) NULL,
    `conversion_note` VARCHAR(200) NULL,
    `remark` VARCHAR(500) NULL,
    `sort_order` INTEGER NOT NULL DEFAULT 0,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `purchase_order_items_order_id_idx`(`order_id`),
    INDEX `purchase_order_items_ingredient_id_idx`(`ingredient_id`),
    INDEX `purchase_order_items_expense_category_idx`(`expense_category`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `purchase_attachments` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `order_id` INTEGER NOT NULL,
    `url` VARCHAR(500) NOT NULL,
    `public_id` VARCHAR(200) NULL,
    `hash` VARCHAR(128) NULL,
    `sort_order` INTEGER NOT NULL DEFAULT 0,
    `created_by_id` INTEGER NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `deleted_at` DATETIME(3) NULL,

    INDEX `purchase_attachments_order_id_idx`(`order_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `purchase_orders` ADD CONSTRAINT `purchase_orders_store_id_fkey` FOREIGN KEY (`store_id`) REFERENCES `stores`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `purchase_orders` ADD CONSTRAINT `purchase_orders_supplier_id_fkey` FOREIGN KEY (`supplier_id`) REFERENCES `suppliers`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `purchase_orders` ADD CONSTRAINT `purchase_orders_created_by_id_fkey` FOREIGN KEY (`created_by_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `purchase_orders` ADD CONSTRAINT `purchase_orders_updated_by_id_fkey` FOREIGN KEY (`updated_by_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `purchase_orders` ADD CONSTRAINT `purchase_orders_voided_by_id_fkey` FOREIGN KEY (`voided_by_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `purchase_order_items` ADD CONSTRAINT `purchase_order_items_order_id_fkey` FOREIGN KEY (`order_id`) REFERENCES `purchase_orders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `purchase_order_items` ADD CONSTRAINT `purchase_order_items_ingredient_id_fkey` FOREIGN KEY (`ingredient_id`) REFERENCES `ingredients`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `purchase_attachments` ADD CONSTRAINT `purchase_attachments_order_id_fkey` FOREIGN KEY (`order_id`) REFERENCES `purchase_orders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
