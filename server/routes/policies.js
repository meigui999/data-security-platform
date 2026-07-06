const express = require('express');
const { query } = require('../config/database');
const { authenticateToken, requireRole } = require('../middleware/auth');

const router = express.Router();

router.get('/', authenticateToken, requireRole(['admin', 'auditor']), async (req, res) => {
  try {
    const { page = 1, limit = 10, assetId } = req.query;
    const offset = (page - 1) * limit;

    let whereClause = 'WHERE 1=1';
    const params = [];

    if (assetId) {
      whereClause += ' AND p.asset_id = ?';
      params.push(assetId);
    }

    const sql = `
      SELECT p.id, p.asset_id, p.allowed_role, p.permission_type,
             p.created_at, p.updated_at,
             a.asset_name
      FROM security_policies p
      LEFT JOIN data_assets a ON p.asset_id = a.id
      ${whereClause}
      ORDER BY p.created_at DESC
      LIMIT ? OFFSET ?
    `;

    const countSql = `SELECT COUNT(*) as total FROM security_policies p ${whereClause}`;

    const [policies, countResult] = await Promise.all([
      query(sql, [...params, parseInt(limit), offset]),
      query(countSql, params)
    ]);

    res.json({
      message: '获取策略列表成功',
      data: policies,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total: countResult[0].total,
        pages: Math.ceil(countResult[0].total / limit)
      }
    });

  } catch (error) {
    console.error('获取策略列表错误:', error);
    res.status(500).json({
      error: '获取策略列表失败',
      code: 'GET_POLICIES_FAILED'
    });
  }
});

router.post('/', authenticateToken, requireRole(['admin']), async (req, res) => {
  try {
    const { asset_id, allowed_role, permission_type } = req.body;

    if (!asset_id || !allowed_role || !permission_type) {
      return res.status(400).json({
        error: '资产ID、允许角色和权限类型不能为空',
        code: 'MISSING_REQUIRED_FIELDS'
      });
    }

    const sql = `
      INSERT INTO security_policies (asset_id, allowed_role, permission_type)
      VALUES (?, ?, ?)
    `;

    const result = await query(sql, [asset_id, allowed_role, permission_type]);

    res.status(201).json({
      message: '策略创建成功',
      policyId: result.insertId
    });

  } catch (error) {
    console.error('创建策略错误:', error);
    res.status(500).json({
      error: '创建策略失败',
      code: 'CREATE_POLICY_FAILED'
    });
  }
});

router.get('/check-access/:assetId', authenticateToken, async (req, res) => {
  try {
    const { assetId } = req.params;
    const userRole = req.user.role;

    const sql = `
      SELECT p.permission_type
      FROM security_policies p
      WHERE p.asset_id = ? AND p.allowed_role = ?
      LIMIT 1
    `;

    const policies = await query(sql, [assetId, userRole]);

    if (policies.length === 0) {
      return res.json({
        hasAccess: false,
        permissionType: null
      });
    }

    res.json({
      hasAccess: true,
      permissionType: policies[0].permission_type
    });

  } catch (error) {
    console.error('检查权限错误:', error);
    res.status(500).json({
      error: '检查权限失败',
      code: 'CHECK_ACCESS_FAILED'
    });
  }
});

router.put('/:id', authenticateToken, requireRole(['admin']), async (req, res) => {
  try {
    const { allowed_role, permission_type } = req.body;

    const sql = `
      UPDATE security_policies
      SET allowed_role = ?, permission_type = ?, updated_at = NOW()
      WHERE id = ?
    `;

    await query(sql, [allowed_role, permission_type, req.params.id]);

    res.json({
      message: '策略更新成功'
    });

  } catch (error) {
    console.error('更新策略错误:', error);
    res.status(500).json({
      error: '更新策略失败',
      code: 'UPDATE_POLICY_FAILED'
    });
  }
});

router.delete('/:id', authenticateToken, requireRole(['admin']), async (req, res) => {
  try {
    const sql = 'DELETE FROM security_policies WHERE id = ?';
    await query(sql, [req.params.id]);

    res.json({
      message: '策略删除成功'
    });

  } catch (error) {
    console.error('删除策略错误:', error);
    res.status(500).json({
      error: '删除策略失败',
      code: 'DELETE_POLICY_FAILED'
    });
  }
});

module.exports = router;
