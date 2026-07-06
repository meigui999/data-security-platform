const mysql = require('mysql2/promise');
const dotenv = require('dotenv');

dotenv.config();

const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'db_security',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});

const testDbConnection = async () => {
  const connection = await pool.getConnection();
  connection.release();
};

const getColumnMeta = async (tableName, columnName) => {
  const [rows] = await pool.query(
    `
    SELECT COLUMN_NAME, IS_NULLABLE, COLUMN_DEFAULT
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = ?
      AND TABLE_NAME = ?
      AND COLUMN_NAME = ?
    `,
    [process.env.DB_NAME || 'db_security', tableName, columnName]
  );
  return rows[0] || null;
};

const addColumnIfMissing = async (tableName, columnName, ddl) => {
  const columnMeta = await getColumnMeta(tableName, columnName);
  if (columnMeta) {
    return;
  }
  await pool.query(`ALTER TABLE ${tableName} ADD COLUMN ${ddl}`);
};

const ensureRuntimeSchema = async () => {
  await addColumnIfMissing('data_assets', 'is_sensitive', "is_sensitive TINYINT(1) NOT NULL DEFAULT 0 COMMENT '是否敏感'");
  await addColumnIfMissing('data_assets', 'asset_desc_cipher', "asset_desc_cipher TEXT NULL COMMENT '资产描述密文'");
  await addColumnIfMissing('data_assets', 'asset_desc_iv', "asset_desc_iv VARCHAR(64) NULL COMMENT '资产描述加密向量'");
  await addColumnIfMissing('audit_logs', 'request_ip', "request_ip VARCHAR(64) NULL COMMENT '请求IP'");
  await pool.query(`
    CREATE TABLE IF NOT EXISTS risk_alerts (
      id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT COMMENT '风险预警ID',
      user_id BIGINT UNSIGNED NOT NULL COMMENT '触发者ID',
      risk_level ENUM('low', 'medium', 'high', 'critical') NOT NULL DEFAULT 'medium' COMMENT '风险等级',
      trigger_reason TEXT NOT NULL COMMENT '触发原因描述',
      status ENUM('unhandled', 'resolved') NOT NULL DEFAULT 'unhandled' COMMENT '处理状态',
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
      CONSTRAINT fk_risk_alerts_user FOREIGN KEY (user_id) REFERENCES users(id)
        ON UPDATE CASCADE ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='风险预警表'
  `);
  await addColumnIfMissing('risk_alerts', 'user_id', "user_id BIGINT UNSIGNED NULL COMMENT '触发者ID'");
  await addColumnIfMissing('risk_alerts', 'trigger_reason', "trigger_reason TEXT NULL COMMENT '触发原因描述'");
  await addColumnIfMissing('risk_alerts', 'status', "status ENUM('unhandled', 'resolved') NOT NULL DEFAULT 'unhandled' COMMENT '处理状态'");
  await addColumnIfMissing('risk_alerts', 'created_at', "created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间'");
  const riskTypeMeta = await getColumnMeta('risk_alerts', 'risk_type');
  if (riskTypeMeta && riskTypeMeta.IS_NULLABLE === 'NO' && riskTypeMeta.COLUMN_DEFAULT === null) {
    await pool.query("ALTER TABLE risk_alerts MODIFY COLUMN risk_type VARCHAR(50) NULL COMMENT '风险类型'");
  }
  const descriptionMeta = await getColumnMeta('risk_alerts', 'description');
  if (descriptionMeta && descriptionMeta.IS_NULLABLE === 'NO' && descriptionMeta.COLUMN_DEFAULT === null) {
    await pool.query("ALTER TABLE risk_alerts MODIFY COLUMN description TEXT NULL COMMENT '描述'");
  }

  // 新增四张审计日志表
  await pool.query(`
    CREATE TABLE IF NOT EXISTS login_log (
      id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
      user_id BIGINT UNSIGNED NULL,
      ip VARCHAR(64) NULL,
      login_time TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      status VARCHAR(20) NOT NULL COMMENT 'success or failed',
      fail_reason TEXT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS operation_log (
      id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
      user_id BIGINT UNSIGNED NULL,
      operation_type VARCHAR(50) NOT NULL,
      operation_object VARCHAR(255) NULL,
      operation_time TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      result VARCHAR(20) NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS data_access_log (
      id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
      user_id BIGINT UNSIGNED NULL,
      data_name VARCHAR(255) NOT NULL,
      data_level VARCHAR(20) NULL,
      access_time TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      access_type VARCHAR(50) NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS permission_log (
      id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
      target_user BIGINT UNSIGNED NOT NULL,
      operator BIGINT UNSIGNED NOT NULL,
      old_role VARCHAR(50) NULL,
      new_role VARCHAR(50) NULL,
      change_time TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);
};

module.exports = {
  pool,
  testDbConnection,
  ensureRuntimeSchema
};
