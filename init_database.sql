-- 数据安全合规管理平台 - 数据库初始化脚本
-- 创建数据库（如果不存在）
CREATE DATABASE IF NOT EXISTS `data-security-db` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE `data-security-db`;

-- ===============================================
-- 1. 用户表 (users)
-- ===============================================
CREATE TABLE IF NOT EXISTS `users` (
  `id` BIGINT AUTO_INCREMENT PRIMARY KEY COMMENT '用户ID',
  `username` VARCHAR(50) NOT NULL UNIQUE COMMENT '用户名',
  `password_hash` VARCHAR(255) NOT NULL COMMENT '加密密码',
  `real_name` VARCHAR(50) NOT NULL COMMENT '真实姓名',
  `email` VARCHAR(100) COMMENT '邮箱',
  `phone` VARCHAR(20) COMMENT '手机号',
  `department` VARCHAR(100) COMMENT '所属部门',
  `role` ENUM('SUPER_ADMIN', 'MANAGER', 'AUDITOR', 'USER') NOT NULL DEFAULT 'USER' COMMENT '用户角色',
  `status` TINYINT DEFAULT 1 COMMENT '状态：0-禁用，1-启用',
  `last_login_at` TIMESTAMP NULL COMMENT '最后登录时间',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  INDEX `idx_username` (`username`),
  INDEX `idx_role` (`role`),
  INDEX `idx_status` (`status`),
  INDEX `idx_department` (`department`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='用户表';

-- ===============================================
-- 2. 数据资产表 (assets)
-- ===============================================
CREATE TABLE IF NOT EXISTS `assets` (
  `id` BIGINT AUTO_INCREMENT PRIMARY KEY COMMENT '资产ID',
  `asset_name` VARCHAR(200) NOT NULL COMMENT '资产名称',
  `asset_type` ENUM('DATABASE', 'FILE', 'API', 'DOCUMENT', 'OTHER') NOT NULL COMMENT '资产类型',
  `data_level` ENUM('L1', 'L2', 'L3', 'L4') NOT NULL COMMENT '数据密级：L1-公开，L2-内部，L3-秘密，L4-极密',
  `description` TEXT COMMENT '资产描述',
  `storage_path` VARCHAR(500) COMMENT '存储路径',
  `file_size` BIGINT DEFAULT 0 COMMENT '文件大小（字节）',
  `owner_id` BIGINT NOT NULL COMMENT '所有者ID',
  `department` VARCHAR(100) COMMENT '所属部门',
  `status` TINYINT DEFAULT 1 COMMENT '状态：0-禁用，1-启用',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  INDEX `idx_asset_name` (`asset_name`),
  INDEX `idx_asset_type` (`asset_type`),
  INDEX `idx_data_level` (`data_level`),
  INDEX `idx_owner_id` (`owner_id`),
  INDEX `idx_status` (`status`),
  FOREIGN KEY (`owner_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='数据资产表';

-- ===============================================
-- 3. 安全策略表 (security_policies)
-- ===============================================
CREATE TABLE IF NOT EXISTS `security_policies` (
  `id` BIGINT AUTO_INCREMENT PRIMARY KEY COMMENT '策略ID',
  `policy_name` VARCHAR(200) NOT NULL COMMENT '策略名称',
  `asset_id` BIGINT NOT NULL COMMENT '关联资产ID',
  `user_id` BIGINT COMMENT '关联用户ID（为空表示部门策略）',
  `department` VARCHAR(100) COMMENT '关联部门',
  `permission_type` ENUM('READ', 'WRITE', 'DELETE', 'DOWNLOAD') NOT NULL COMMENT '权限类型',
  `effective_time` TIMESTAMP NULL COMMENT '生效时间',
  `expire_time` TIMESTAMP NULL COMMENT '过期时间',
  `status` TINYINT DEFAULT 1 COMMENT '状态：0-禁用，1-启用',
  `created_by` BIGINT NOT NULL COMMENT '创建者ID',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  INDEX `idx_policy_name` (`policy_name`),
  INDEX `idx_asset_id` (`asset_id`),
  INDEX `idx_user_id` (`user_id`),
  INDEX `idx_department` (`department`),
  INDEX `idx_status` (`status`),
  FOREIGN KEY (`asset_id`) REFERENCES `assets`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='安全策略表';

-- ===============================================
-- 4. 审计日志表 (audit_logs)
-- ===============================================
CREATE TABLE IF NOT EXISTS `audit_logs` (
  `id` BIGINT AUTO_INCREMENT PRIMARY KEY COMMENT '日志ID',
  `user_id` BIGINT NOT NULL COMMENT '操作用户ID',
  `action_type` ENUM('LOGIN', 'LOGOUT', 'CREATE', 'READ', 'UPDATE', 'DELETE', 'DOWNLOAD', 'ACCESS_DENIED') NOT NULL COMMENT '操作类型',
  `target_type` ENUM('USER', 'ASSET', 'POLICY', 'SYSTEM') NOT NULL COMMENT '目标类型',
  `target_id` BIGINT COMMENT '目标ID',
  `target_name` VARCHAR(200) COMMENT '目标名称',
  `description` TEXT COMMENT '操作描述',
  `ip_address` VARCHAR(45) COMMENT 'IP地址',
  `user_agent` TEXT COMMENT '用户代理',
  `status` ENUM('SUCCESS', 'FAILED') NOT NULL COMMENT '操作状态',
  `error_message` TEXT COMMENT '错误信息',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  INDEX `idx_user_id` (`user_id`),
  INDEX `idx_action_type` (`action_type`),
  INDEX `idx_target_type` (`target_type`),
  INDEX `idx_status` (`status`),
  INDEX `idx_created_at` (`created_at`),
  FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='审计日志表';

-- ===============================================
-- 5. 风险告警表 (risk_alerts)
-- ===============================================
CREATE TABLE IF NOT EXISTS `risk_alerts` (
  `id` BIGINT AUTO_INCREMENT PRIMARY KEY COMMENT '告警ID',
  `alert_type` ENUM('UNAUTHORIZED_ACCESS', 'FREQUENT_OPERATION', 'NON_WORKING_HOURS', 'DATA_LEAKAGE') NOT NULL COMMENT '告警类型',
  `alert_level` ENUM('LOW', 'MEDIUM', 'HIGH', 'CRITICAL') NOT NULL COMMENT '告警级别',
  `user_id` BIGINT COMMENT '关联用户ID',
  `asset_id` BIGINT COMMENT '关联资产ID',
  `description` TEXT NOT NULL COMMENT '告警描述',
  `risk_score` INT DEFAULT 0 COMMENT '风险分数',
  `status` ENUM('PENDING', 'PROCESSING', 'RESOLVED', 'IGNORED') DEFAULT 'PENDING' COMMENT '处理状态',
  `resolved_by` BIGINT COMMENT '处理人ID',
  `resolved_at` TIMESTAMP NULL COMMENT '处理时间',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  INDEX `idx_alert_type` (`alert_type`),
  INDEX `idx_alert_level` (`alert_level`),
  INDEX `idx_user_id` (`user_id`),
  INDEX `idx_asset_id` (`asset_id`),
  INDEX `idx_status` (`status`),
  INDEX `idx_created_at` (`created_at`),
  FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE SET NULL,
  FOREIGN KEY (`asset_id`) REFERENCES `assets`(`id`) ON DELETE SET NULL,
  FOREIGN KEY (`resolved_by`) REFERENCES `users`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='风险告警表';

-- ===============================================
-- 6. 初始化数据
-- ===============================================

-- 插入默认管理员用户（密码：admin123）
INSERT INTO `users` (`username`, `password_hash`, `real_name`, `email`, `phone`, `department`, `role`, `status`) 
VALUES 
('admin', '$2a$12$LQv3c1yqBWVHx9B3YbW8UeB7JkZ5X2Y1V3C6D9E2F4G7H8I9J0K1L2M3N4O5P6Q', '系统管理员', 'admin@company.com', '13800138000', 'IT部门', 'SUPER_ADMIN', 1)
ON DUPLICATE KEY UPDATE 
  `password_hash` = VALUES(`password_hash`),
  `real_name` = VALUES(`real_name`),
  `email` = VALUES(`email`),
  `phone` = VALUES(`phone`),
  `department` = VALUES(`department`),
  `role` = VALUES(`role`),
  `status` = VALUES(`status`);

-- 插入示例数据资产
INSERT INTO `assets` (`asset_name`, `asset_type`, `data_level`, `description`, `storage_path`, `owner_id`, `department`) 
VALUES 
('客户信息数据库', 'DATABASE', 'L3', '包含客户基本信息、联系方式等敏感数据', '/databases/customer_db', 1, '销售部'),
('财务报表', 'FILE', 'L4', '公司年度财务报表，包含核心商业机密', '/files/financial_reports', 1, '财务部'),
('API接口文档', 'API', 'L2', '内部系统API接口文档', '/docs/api_docs', 1, '技术部'),
('员工手册', 'DOCUMENT', 'L1', '公司员工手册，公开信息', '/docs/employee_handbook', 1, '人事部')
ON DUPLICATE KEY UPDATE 
  `asset_name` = VALUES(`asset_name`),
  `asset_type` = VALUES(`asset_type`),
  `data_level` = VALUES(`data_level`),
  `description` = VALUES(`description`),
  `storage_path` = VALUES(`storage_path`),
  `owner_id` = VALUES(`owner_id`),
  `department` = VALUES(`department`);

-- 插入示例安全策略
INSERT INTO `security_policies` (`policy_name`, `asset_id`, `user_id`, `permission_type`, `effective_time`, `expire_time`, `created_by`) 
VALUES 
('销售部访问客户数据', 1, NULL, 'READ', NOW(), DATE_ADD(NOW(), INTERVAL 1 YEAR), 1),
('财务部编辑财务报表', 2, NULL, 'WRITE', NOW(), DATE_ADD(NOW(), INTERVAL 1 YEAR), 1)
ON DUPLICATE KEY UPDATE 
  `policy_name` = VALUES(`policy_name`),
  `asset_id` = VALUES(`asset_id`),
  `user_id` = VALUES(`user_id`),
  `permission_type` = VALUES(`permission_type`),
  `effective_time` = VALUES(`effective_time`),
  `expire_time` = VALUES(`expire_time`),
  `created_by` = VALUES(`created_by`);

-- 显示表结构信息
SELECT 
  TABLE_NAME,
  TABLE_ROWS,
  CREATE_TIME,
  UPDATE_TIME
FROM information_schema.TABLES 
WHERE TABLE_SCHEMA = 'data-security-db';

-- 显示各表记录数
SELECT 
  'users' as table_name, COUNT(*) as record_count FROM users
UNION ALL
SELECT 'assets', COUNT(*) FROM assets
UNION ALL
SELECT 'security_policies', COUNT(*) FROM security_policies
UNION ALL
SELECT 'audit_logs', COUNT(*) FROM audit_logs
UNION ALL
SELECT 'risk_alerts', COUNT(*) FROM risk_alerts;

-- 完成提示
SELECT '✅ 数据库初始化完成！' as message;