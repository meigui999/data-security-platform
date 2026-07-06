const bcrypt = require('bcryptjs');
const { query } = require('../config/database');

class User {
  // 创建用户
  static async create(userData) {
    const {
      username,
      password,
      role = 'staff'
    } = userData;

    const hashedPassword = await bcrypt.hash(password, 12);

    const sql = `
      INSERT INTO users (username, password_hash, role)
      VALUES (?, ?, ?)
    `;
    
    const result = await query(sql, [
      username, hashedPassword, role
    ]);

    return result.insertId;
  }

  // 根据用户名查找用户
  static async findByUsername(username) {
    const sql = `SELECT * FROM users WHERE username = ?`;
    
    const users = await query(sql, [username]);
    return users[0] || null;
  }

  static async findById(id) {
    const sql = `SELECT * FROM users WHERE id = ?`;
    
    const users = await query(sql, [id]);
    return users[0] || null;
  }

  static async verifyPassword(plainPassword, hashedPassword) {
    console.log('🔐 密码验证日志（bcrypt 比对）:');
    console.log('前端密码:', plainPassword);
    console.log('数据库密码哈希:', hashedPassword);

    const result = await bcrypt.compare(plainPassword, hashedPassword);
    console.log('🔑 bcrypt 比对结果:', result);

    return result;
  }

  // 更新用户信息
  static async update(id, updateData) {
    const allowedFields = ['role'];
    const updates = [];
    const values = [];

    Object.keys(updateData).forEach(key => {
      if (allowedFields.includes(key)) {
        updates.push(`${key} = ?`);
        values.push(updateData[key]);
      }
    });

    if (updates.length === 0) {
      throw new Error('没有有效的更新字段');
    }

    values.push(id);
    const sql = `UPDATE users SET ${updates.join(', ')} WHERE id = ?`;

    await query(sql, values);
    return true;
  }

  // 获取用户列表（分页）
  static async findAll(page = 1, limit = 10) {
    page = Math.max(1, parseInt(page) || 1)
    limit = Math.min(100, Math.max(1, parseInt(limit) || 10))
    const offset = (page - 1) * limit;

    const sql = `
      SELECT u.id, u.username, u.role, u.created_at, u.updated_at
      FROM users u
      ORDER BY u.created_at DESC
      LIMIT ? OFFSET ?
    `;

    const countSql = `SELECT COUNT(*) as total FROM users u`;

    const [users, countResult] = await Promise.all([
      query(sql, [limit, offset]),
      query(countSql)
    ]);

    return {
      users,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total: countResult[0].total,
        pages: Math.ceil(countResult[0].total / limit)
      }
    };
  }

  // 更新最后登录时间
  static async updateLastLogin(id) {
    try {
      const sql = 'UPDATE users SET updated_at = NOW() WHERE id = ?';
      await query(sql, [id]);
    } catch (error) {
      console.error('更新登录时间失败:', error.message);
    }
  }
}

module.exports = User;