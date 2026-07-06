const mysql = require('mysql2/promise');
require('dotenv').config();

const dbConfig = {
  host: process.env.DB_HOST || 'localhost',
  port: process.env.DB_PORT || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'db_security',
  charset: 'utf8mb4'
};

async function migrate() {
  const connection = await mysql.createConnection(dbConfig);

  try {
    console.log('开始创建数据资产存储相关表...\n');

    await connection.query(`
      CREATE TABLE IF NOT EXISTS asset_files (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        asset_id BIGINT UNSIGNED NULL,
        file_name VARCHAR(255) NOT NULL,
        file_type ENUM('excel', 'word', 'database_table') NOT NULL,
        file_path VARCHAR(500) NULL,
        file_size BIGINT UNSIGNED DEFAULT 0,
        original_name VARCHAR(255) NULL,
        mime_type VARCHAR(100) NULL,
        table_config JSON NULL,
        created_by BIGINT UNSIGNED NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_asset_id (asset_id),
        INDEX idx_file_type (file_type),
        INDEX idx_created_by (created_by)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    console.log('asset_files 表创建成功');

    await connection.query(`
      CREATE TABLE IF NOT EXISTS asset_file_permissions (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        file_id BIGINT UNSIGNED NOT NULL,
        role VARCHAR(50) NOT NULL,
        can_view TINYINT(1) DEFAULT 1,
        can_download TINYINT(1) DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_file_id (file_id),
        INDEX idx_role (role),
        UNIQUE KEY uk_file_role (file_id, role)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    console.log('asset_file_permissions 表创建成功');

    console.log('\n数据资产存储表迁移完成!');
  } catch (error) {
    console.error('迁移失败:', error.message);
    throw error;
  } finally {
    await connection.end();
  }
}

migrate()
  .then(() => {
    console.log('迁移脚本执行完毕');
    process.exit(0);
  })
  .catch((err) => {
    console.error('迁移脚本执行失败:', err);
    process.exit(1);
  });