const express = require('express');
const User = require('../models/User');
const { generateToken } = require('../config/jwt');
const { authenticateToken } = require('../middleware/auth');

const router = express.Router();

// 用户登录
router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body;

    console.log('前端传来的数据:', req.body);

    if (!username || !password) {
      return res.status(400).json({
        error: '用户名和密码不能为空',
        code: 'MISSING_CREDENTIALS'
      });
    }

    const user = await User.findByUsername(username);
    console.log('数据库查到的用户:', user);
    
    if (!user) {
      console.log('❌ 用户不存在');
      return res.status(401).json({
        error: '用户名或密码错误',
        code: 'INVALID_CREDENTIALS'
      });
    }

    console.log('前端传来的密码:', password);
    console.log('数据库存储的密码哈希:', user.password_hash);
    const isValidPassword = await User.verifyPassword(password, user.password_hash);
    console.log('密码比对结果:', isValidPassword);
    
    if (!isValidPassword) {
      console.log('❌ 密码比对失败');
      return res.status(401).json({
        error: '用户名或密码错误',
        code: 'INVALID_CREDENTIALS'
      });
    }

    // 更新最后登录时间
    await User.updateLastLogin(user.id);

    // 生成 Token
    const tokenPayload = {
      id: user.id,
      username: user.username,
      role: user.role
    };

    const token = generateToken(tokenPayload);

    res.json({
      message: '登录成功',
      token,
      user: {
        id: user.id,
        username: user.username,
        role: user.role
      }
    });

  } catch (error) {
    console.error('登录错误:', error);
    res.status(500).json({
      error: '登录失败，请稍后重试',
      code: 'LOGIN_FAILED'
    });
  }
});

// 用户注册
router.post('/register', async (req, res) => {
  try {
    const { username, password, role } = req.body;

    if (!username || !password) {
      return res.status(400).json({
        error: '用户名和密码不能为空',
        code: 'MISSING_REQUIRED_FIELDS'
      });
    }

    const existingUser = await User.findByUsername(username);
    if (existingUser) {
      return res.status(400).json({
        error: '用户名已存在',
        code: 'USERNAME_EXISTS'
      });
    }

    const userId = await User.create({
      username,
      password,
      role: role || 'staff'
    });

    res.status(201).json({
      message: '用户注册成功',
      userId
    });

  } catch (error) {
    console.error('注册错误:', error);
    res.status(500).json({
      error: '注册失败，请稍后重试',
      code: 'REGISTRATION_FAILED'
    });
  }
});

// 获取当前用户信息
router.get('/me', authenticateToken, async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({
        error: '用户不存在',
        code: 'USER_NOT_FOUND'
      });
    }

    res.json({
      user: {
        id: user.id,
        username: user.username,
        role: user.role,
        createdAt: user.created_at
      }
    });

  } catch (error) {
    console.error('获取用户信息错误:', error);
    res.status(500).json({
      error: '获取用户信息失败',
      code: 'GET_USER_FAILED'
    });
  }
});

// 刷新 Token
router.post('/refresh', authenticateToken, async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({
        error: '用户不存在',
        code: 'USER_NOT_FOUND'
      });
    }

    const tokenPayload = {
      id: user.id,
      username: user.username,
      role: user.role
    };

    const newToken = generateToken(tokenPayload);

    res.json({
      message: 'Token 刷新成功',
      token: newToken
    });

  } catch (error) {
    console.error('刷新 Token 错误:', error);
    res.status(500).json({
      error: 'Token 刷新失败',
      code: 'REFRESH_TOKEN_FAILED'
    });
  }
});

module.exports = router;