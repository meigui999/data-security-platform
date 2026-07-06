const mysql = require('mysql2/promise');
const fs = require('fs/promises');
const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const DB_HOST = process.env.DB_HOST || 'localhost';
const DB_PORT = Number(process.env.DB_PORT || 3306);
const DB_USER = process.env.DB_USER || 'root';
const DB_PASSWORD = process.env.DB_PASSWORD || '0609';
const DB_NAME = process.env.DB_NAME || 'db_security';

const escapeIdentifier = (value) => `\`${String(value).replace(/`/g, '``')}\``;

const initDb = async () => {
  let connection;
  try {
    connection = await mysql.createConnection({
      host: DB_HOST,
      port: DB_PORT,
      user: DB_USER,
      password: DB_PASSWORD,
      multipleStatements: true
    });

    const [rows] = await connection.query(
      'SELECT SCHEMA_NAME FROM INFORMATION_SCHEMA.SCHEMATA WHERE SCHEMA_NAME = ?',
      [DB_NAME]
    );

    if (rows.length === 0) {
      await connection.query(
        `CREATE DATABASE ${escapeIdentifier(DB_NAME)} DEFAULT CHARACTER SET utf8mb4 DEFAULT COLLATE utf8mb4_unicode_ci`
      );
      console.log(`✅ 数据库 ${DB_NAME} 创建成功`);
    } else {
      console.log(`ℹ️ 数据库 ${DB_NAME} 已存在，跳过创建`);
    }

    const schemaPath = path.resolve(__dirname, '../schema.sql');
    const schemaSql = await fs.readFile(schemaPath, 'utf8');
    await connection.query(schemaSql);

    console.log('🎉 数据库初始化完成，schema.sql 已执行');
  } catch (error) {
    console.error('❌ 数据库初始化失败：', error.message);
    process.exitCode = 1;
  } finally {
    if (connection) {
      await connection.end();
      console.log('🔌 数据库连接已关闭');
    }
  }
};

initDb();
