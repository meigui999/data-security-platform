const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { pool } = require('../config/db');
const logger = require('../utils/logger');

const allowedRoles = new Set(['admin', 'staff', 'auditor']);

const register = async (req, res) => {
  try {
    const { username, password, role = 'staff' } = req.body;

    if (!username || !password) {
      return res.status(400).json({ message: '用户名和密码不能为空' });
    }

    if (!allowedRoles.has(role)) {
      return res.status(400).json({ message: '角色不合法' });
    }

    const [exists] = await pool.query('SELECT id FROM users WHERE username = ? LIMIT 1', [username]);
    if (exists.length > 0) {
      return res.status(409).json({ message: '用户名已存在' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const [result] = await pool.query(
      'INSERT INTO users (username, password_hash, role) VALUES (?, ?, ?)',
      [username, passwordHash, role]
    );

    return res.status(201).json({
      message: '注册成功',
      user: {
        id: result.insertId,
        username,
        role
      }
    });
  } catch (error) {
    return res.status(500).json({ message: '注册失败', error: error.message });
  }
};

const login = async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({ message: '用户名和密码不能为空' });
    }

    const [rows] = await pool.query(
      'SELECT id, username, password_hash, role FROM users WHERE username = ? LIMIT 1',
      [username]
    );

    const ip = req.headers['x-forwarded-for']?.split(',')[0].trim() || req.ip || '';

    if (rows.length === 0) {
      await logger.logLogin(null, ip, 'failed', 'User not found');
      return res.status(401).json({ message: '用户名或密码错误' });
    }

    const user = rows[0];
    const isPasswordValid = await bcrypt.compare(password, user.password_hash);

    if (!isPasswordValid) {
      await logger.logLogin(user.id, ip, 'failed', 'Invalid password');
      return res.status(401).json({ message: '用户名或密码错误' });
    }

    await logger.logLogin(user.id, ip, 'success');

    const token = jwt.sign(
      {
        id: user.id,
        username: user.username,
        role: user.role
      },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    return res.json({
      message: '登录成功',
      token,
      user: {
        id: user.id,
        username: user.username,
        role: user.role
      }
    });
  } catch (error) {
    return res.status(500).json({ message: '登录失败', error: error.message });
  }
};

const me = async (req, res) => {
  res.json({
    message: '获取用户信息成功',
    user: req.user
  });
};

const updateUserRole = async (req, res) => {
  try {
    const { target_user_id, new_role } = req.body;
    if (!target_user_id || !new_role) {
      return res.status(400).json({ message: 'Missing target_user_id or new_role' });
    }
    if (!allowedRoles.has(new_role)) {
      return res.status(400).json({ message: 'Invalid role' });
    }

    const [users] = await pool.query('SELECT role FROM users WHERE id = ?', [target_user_id]);
    if (users.length === 0) {
      return res.status(404).json({ message: 'User not found' });
    }

    const old_role = users[0].role;
    if (old_role === new_role) {
      return res.json({ message: 'Role not changed' });
    }

    await pool.query('UPDATE users SET role = ? WHERE id = ?', [new_role, target_user_id]);

    await logger.logPermissionChange(target_user_id, req.user.id, old_role, new_role);

    res.json({ message: 'Role updated successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Failed to update role', error: error.message });
  }
};

module.exports = {
  register,
  login,
  me,
  updateUserRole
};
