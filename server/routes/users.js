const express = require('express');
const User = require('../models/User');
const { authenticateToken, requireRole } = require('../middleware/auth');

const router = express.Router();

router.get('/', authenticateToken, requireRole(['admin', 'auditor']), async (req, res) => {
  try {
    const { page = 1, limit = 10 } = req.query;

    const result = await User.findAll(page, limit);

    res.json({
      message: '获取用户列表成功',
      data: result.users,
      pagination: result.pagination
    });

  } catch (error) {
    console.error('获取用户列表错误:', error.message, error.stack)
    res.status(500).json({
      error: '获取用户列表失败',
      code: 'GET_USERS_FAILED',
      detail: process.env.NODE_ENV === 'development' ? error.message : undefined
    })
  }
});

router.get('/:id', authenticateToken, async (req, res) => {
  try {
    const user = await User.findById(req.params.id);

    if (!user) {
      return res.status(404).json({
        error: '用户不存在',
        code: 'USER_NOT_FOUND'
      });
    }

    res.json({
      message: '获取用户信息成功',
      data: {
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

router.put('/:id', authenticateToken, requireRole(['admin']), async (req, res) => {
  try {
    const { role } = req.body;

    await User.update(req.params.id, { role });

    res.json({
      message: '用户信息更新成功'
    });

  } catch (error) {
    console.error('更新用户信息错误:', error);
    res.status(500).json({
      error: '更新用户信息失败',
      code: 'UPDATE_USER_FAILED'
    });
  }
});

router.delete('/:id', authenticateToken, requireRole(['admin']), async (req, res) => {
  try {
    const { query } = require('../config/database');
    const sql = 'DELETE FROM users WHERE id = ?';
    await query(sql, [req.params.id]);

    res.json({
      message: '用户删除成功'
    });

  } catch (error) {
    console.error('删除用户错误:', error);
    res.status(500).json({
      error: '删除用户失败',
      code: 'DELETE_USER_FAILED'
    });
  }
});

module.exports = router;
