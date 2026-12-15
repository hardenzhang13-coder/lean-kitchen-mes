-- AddTable: agent_credentials
-- 外部 AI Agent 接入凭证（机器令牌）。只存 SHA-256 哈希，明文仅在签发时显示一次。
-- 本迁移仅新建表并建立到 users 的外键，不读写任何业务表，无 UPDATE / DELETE。
CREATE TABLE `agent_credentials` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(191) NOT NULL,
    `token_hash` VARCHAR(191) NOT NULL,
    `token_prefix` VARCHAR(191) NOT NULL,
    `user_id` INTEGER NOT NULL,
    `tenant_key` VARCHAR(191) NOT NULL DEFAULT 'default',
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `expires_at` DATETIME(3) NULL,
    `last_used_at` DATETIME(3) NULL,
    `revoked_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `agent_credentials_token_hash_key`(`token_hash`),
    INDEX `agent_credentials_user_id_idx`(`user_id`),
    INDEX `agent_credentials_is_active_idx`(`is_active`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `agent_credentials` ADD CONSTRAINT `agent_credentials_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
