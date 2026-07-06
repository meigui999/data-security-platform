const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
require('dotenv').config();

// 数据库连接配置
const dbConfig = {
  host: process.env.DB_HOST || 'localhost',
  port: process.env.DB_PORT || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'data_security_platform',
  charset: 'utf8mb4',
  timezone: '+08:00'
};

// 创建 users 表的 SQL 语句
const createUsersTableSQL = `
CREATE TABLE IF NOT EXISTS users (
  id BIGINT AUTO_INCREMENT PRIMARY KEY COMMENT '用户ID',
  username VARCHAR(50) NOT NULL UNIQUE COMMENT '用户名',
  password VARCHAR(255) NOT NULL COMMENT '加密密码',
  real_name VARCHAR(50) NOT NULL COMMENT '真实姓名',
  email VARCHAR(100) COMMENT '邮箱',
  phone VARCHAR(20) COMMENT '手机号',
  department VARCHAR(100) COMMENT '所属部门',
  role ENUM('admin', 'auditor', 'user') NOT NULL DEFAULT 'user' COMMENT '用户角色',
  status TINYINT DEFAULT 1 COMMENT '状态：0-禁用，1-启用',
  last_login_at TIMESTAMP NULL COMMENT '最后登录时间',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  INDEX idx_username (username),
  INDEX idx_role (role),
  INDEX idx_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='用户表';
`;

// 创建其他相关表的 SQL 语句
const createAssetsTableSQL = `
CREATE TABLE IF NOT EXISTS assets (
  id BIGINT AUTO_INCREMENT PRIMARY KEY COMMENT '资产ID',
  name VARCHAR(200) NOT NULL COMMENT '资产名称',
  type ENUM('CUSTOMER', 'FINANCIAL', 'CODE', 'DOCUMENT') NOT NULL COMMENT '资产类型',
  classification ENUM('L1', 'L2', 'L3', 'L4') NOT NULL DEFAULT 'L1' COMMENT '数据密级',
  owner_dept VARCHAR(100) NOT NULL COMMENT '所属部门',
  description TEXT COMMENT '资产描述',
  storage_path VARCHAR(500) COMMENT '存储路径',
  status TINYINT DEFAULT 1 COMMENT '状态：0-禁用，1-启用',
  created_by BIGINT COMMENT '创建人ID',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  INDEX idx_name (name),
  INDEX idx_type (type),
  INDEX idx_classification (classification),
  INDEX idx_owner_dept (owner_dept),
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='数据资产表';
`;

const createPoliciesTableSQL = `
CREATE TABLE IF NOT EXISTS policies (
  id BIGINT AUTO_INCREMENT PRIMARY KEY COMMENT '策略ID',
  asset_id BIGINT NOT NULL COMMENT '资产ID',
  user_id BIGINT NOT NULL COMMENT '用户ID',
  action_type ENUM('READ', 'WRITE', 'DELETE') NOT NULL COMMENT '操作类型',
  permission_level ENUM('ALLOW', 'DENY') NOT NULL DEFAULT 'ALLOW' COMMENT '权限级别',
  effective_from TIMESTAMP NULL COMMENT '生效开始时间',
  effective_to TIMESTAMP NULL COMMENT '生效结束时间',
  status TINYINT DEFAULT 1 COMMENT '状态：0-禁用，1-启用',
  created_by BIGINT COMMENT '创建人ID',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  INDEX idx_asset_id (asset_id),
  INDEX idx_user_id (user_id),
  INDEX idx_action_type (action_type),
  FOREIGN KEY (asset_id) REFERENCES assets(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='安全策略表';
`;

const createAuditLogsTableSQL = `
CREATE TABLE IF NOT EXISTS audit_logs (
  id BIGINT AUTO_INCREMENT PRIMARY KEY COMMENT '日志ID',
  user_id BIGINT NOT NULL COMMENT '用户ID',
  action VARCHAR(100) NOT NULL COMMENT '操作类型',
  target_type VARCHAR(50) NOT NULL COMMENT '目标类型',
  target_id BIGINT COMMENT '目标ID',
  target_name VARCHAR(200) COMMENT '目标名称',
  ip_address VARCHAR(45) COMMENT 'IP地址',
  user_agent TEXT COMMENT '用户代理',
  status ENUM('SUCCESS', 'FAILED') NOT NULL DEFAULT 'SUCCESS' COMMENT '操作状态',
  details JSON COMMENT '操作详情',
  risk_level ENUM('LOW', 'MEDIUM', 'HIGH') DEFAULT 'LOW' COMMENT '风险等级',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  INDEX idx_user_id (user_id),
  INDEX idx_action (action),
  INDEX idx_created_at (created_at),
  INDEX idx_risk_level (risk_level),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='审计日志表';
`;

const createRisksTableSQL = `
CREATE TABLE IF NOT EXISTS risks (
  id BIGINT AUTO_INCREMENT PRIMARY KEY COMMENT '风险ID',
  title VARCHAR(200) NOT NULL COMMENT '风险标题',
  description TEXT COMMENT '风险描述',
  risk_level ENUM('LOW', 'MEDIUM', 'HIGH') NOT NULL DEFAULT 'LOW' COMMENT '风险等级',
  risk_type VARCHAR(50) NOT NULL COMMENT '风险类型',
  asset_id BIGINT COMMENT '关联资产ID',
  user_id BIGINT COMMENT '关联用户ID',
  status ENUM('PENDING', 'PROCESSING', 'RESOLVED', 'CLOSED') DEFAULT 'PENDING' COMMENT '处理状态',
  resolved_by BIGINT COMMENT '处理人ID',
  resolved_at TIMESTAMP NULL COMMENT '处理时间',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  INDEX idx_risk_level (risk_level),
  INDEX idx_status (status),
  INDEX idx_created_at (created_at),
  FOREIGN KEY (asset_id) REFERENCES assets(id) ON DELETE SET NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
  FOREIGN KEY (resolved_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='风险告警表';
`;

// 检查并创建数据库的函数
async function createDatabaseIfNotExists() {
  try {
    // 先连接到 MySQL 服务器（不指定数据库）
    const tempConfig = { ...dbConfig };
    delete tempConfig.database; // 移除数据库名
    
    const connection = await mysql.createConnection(tempConfig);
    
    // 创建数据库（如果不存在）
    await connection.execute(`CREATE DATABASE IF NOT EXISTS \`${dbConfig.database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
    console.log(`✅ 数据库 ${dbConfig.database} 已创建或已存在`);
    
    await connection.end();
    return true;
  } catch (error) {
    console.error('❌ 创建数据库失败:', error.message);
    return false;
  }
}

// 创建表的函数
async function createTables(connection) {
  try {
    console.log('📊 开始创建数据表...');
    
    // 创建 users 表
    await connection.execute(createUsersTableSQL);
    console.log('✅ users 表创建成功');
    
    // 创建 assets 表
    await connection.execute(createAssetsTableSQL);
    console.log('✅ assets 表创建成功');
    
    // 创建 policies 表
    await connection.execute(createPoliciesTableSQL);
    console.log('✅ policies 表创建成功');
    
    // 创建 audit_logs 表
    await connection.execute(createAuditLogsTableSQL);
    console.log('✅ audit_logs 表创建成功');
    
    // 创建 risks 表
    await connection.execute(createRisksTableSQL);
    console.log('✅ risks 表创建成功');
    
    return true;
  } catch (error) {
    console.error('❌ 创建表失败:', error.message);
    return false;
  }
}

// 插入管理员账号的函数
async function insertAdminUser(connection) {
  try {
    console.log('👤 开始插入管理员账号...');
    
    // 检查是否已存在 admin 账号
    const [existingUsers] = await connection.execute(
      'SELECT id FROM users WHERE username = ?',
      ['admin']
    );
    
    if (existingUsers.length > 0) {
      console.log('ℹ️  admin 账号已存在，跳过插入');
      return true;
    }
    
    // 使用 bcrypt 加密密码
    const saltRounds = parseInt(process.env.BCRYPT_SALT_ROUNDS) || 12;
    const hashedPassword = await bcrypt.hash('admin123', saltRounds);
    
    // 插入管理员账号
    const [result] = await connection.execute(
      `INSERT INTO users (
        username, password, real_name, email, phone, department, role, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        'admin',
        hashedPassword,
        '系统管理员',
        'admin@company.com',
        '13800138000',
        'IT部门',
        'admin',
        1
      ]
    );
    
    console.log(`✅ 管理员账号创建成功，用户ID: ${result.insertId}`);
    console.log('📋 登录信息:');
    console.log('   用户名: admin');
    console.log('   密码: admin123');
    console.log('   角色: 系统管理员');
    
    return true;
  } catch (error) {
    console.error('❌ 插入管理员账号失败:', error.message);
    return false;
  }
}

// 插入一些测试数据的函数
async function insertTestData(connection) {
  try {
    console.log('🧪 开始插入测试数据...');
    
    // 插入测试用户
    const testUsers = [
      ['auditor1', 'auditor123', '审计员张三', 'auditor1@company.com', '13800138001', '审计部', 'auditor'],
      ['user1', 'user123', '普通用户李四', 'user1@company.com', '13800138002', '销售部', 'user'],
      ['user2', 'user123', '普通用户王五', 'user2@company.com', '13800138003', '市场部', 'user']
    ];
    
    for (const user of testUsers) {
      const [existing] = await connection.execute('SELECT id FROM users WHERE username = ?', [user[0]]);
      if (existing.length === 0) {
        const hashedPassword = await bcrypt.hash(user[1], 12);
        await connection.execute(
          'INSERT INTO users (username, password, real_name, email, phone, department, role, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
          [...user.slice(0, 6), user[6], 1]
        );
      }
    }
    
    console.log('✅ 测试用户数据插入成功');
    
    // 插入测试资产数据
    const testAssets = [
      ['客户信息表', 'CUSTOMER', 'L3', '销售部', '公司客户基本信息表'],
      ['财务报表', 'FINANCIAL', 'L4', '财务部', '公司年度财务报表'],
      ['产品代码', 'CODE', 'L2', '研发部', '核心产品源代码'],
      ['项目文档', 'DOCUMENT', 'L1', '项目管理部', '项目相关文档资料']
    ];
    
    for (const asset of testAssets) {
      const [existing] = await connection.execute('SELECT id FROM assets WHERE name = ?', [asset[0]]);
      if (existing.length === 0) {
        await connection.execute(
          'INSERT INTO assets (name, type, classification, owner_dept, description, created_by) VALUES (?, ?, ?, ?, ?, ?)',
          [...asset, 1]
        );
      }
    }
    
    console.log('✅ 测试资产数据插入成功');
    
    return true;
  } catch (error) {
    console.error('❌ 插入测试数据失败:', error.message);
    return false;
  }
}

// 主函数
async function main() {
  console.log('🚀 开始初始化数据安全平台数据库...\n');
  
  try {
    // 1. 检查并创建数据库
    const dbCreated = await createDatabaseIfNotExists();
    if (!dbCreated) {
      console.error('❌ 数据库创建失败，请检查 MySQL 服务是否运行');
      process.exit(1);
    }
    
    // 2. 连接到数据库
    const connection = await mysql.createConnection(dbConfig);
    console.log('✅ 数据库连接成功\n');
    
    // 3. 创建所有表
    const tablesCreated = await createTables(connection);
    if (!tablesCreated) {
      console.error('❌ 表创建失败');
      await connection.end();
      process.exit(1);
    }
    
    console.log('');
    
    // 4. 插入管理员账号
    const adminInserted = await insertAdminUser(connection);
    if (!adminInserted) {
      console.error('❌ 管理员账号插入失败');
      await connection.end();
      process.exit(1);
    }
    
    console.log('');
    
    // 5. 插入测试数据（可选）
    const testDataInserted = await insertTestData(connection);
    if (!testDataInserted) {
      console.warn('⚠️  测试数据插入失败，但不影响主要功能');
    }
    
    console.log('');
    
    // 6. 关闭连接
    await connection.end();
    
    console.log('🎉 数据库初始化完成！');
    console.log('📋 下一步操作:');
    console.log('   1. 启动后端服务: cd server && npm start');
    console.log('   2. 启动前端服务: cd frontend && npm run dev');
    console.log('   3. 访问 http://localhost:5173 进行登录');
    console.log('');
    console.log('🔑 默认登录账号:');
    console.log('   用户名: admin');
    console.log('   密码: admin123');
    
  } catch (error) {
    console.error('❌ 初始化失败:', error.message);
    console.error('💡 请检查:');
    console.error('   - MySQL 服务是否运行');
    console.error('   - 数据库配置是否正确');
    console.error('   - 网络连接是否正常');
    process.exit(1);
  }
}

// 运行主函数
if (require.main === module) {
  main();
}

module.exports = { main };