const mysql = require('mysql2/promise');

(async () => {
  const conn = await mysql.createConnection({
    host: 'localhost',
    user: 'root',
    password: '0609',
    database: 'db_security',
    multipleStatements: true
  });

  console.log('创建 asset_approvals 表...');

  await conn.query(`
    CREATE TABLE IF NOT EXISTS asset_approvals (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      asset_id BIGINT UNSIGNED NOT NULL,
      requested_by BIGINT UNSIGNED NOT NULL,
      request_type ENUM('edit', 'view_storage') NOT NULL DEFAULT 'edit',
      original_data JSON NULL,
      proposed_data JSON NOT NULL,
      status ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'pending',
      reviewed_by BIGINT UNSIGNED NULL,
      review_comment VARCHAR(500) NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_asset_id (asset_id),
      INDEX idx_requested_by (requested_by),
      INDEX idx_status (status)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  console.log('asset_approvals 表创建成功');
  await conn.end();
  process.exit(0);
})().catch(err => {
  console.error('迁移失败:', err);
  process.exit(1);
});