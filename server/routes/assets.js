const express = require('express');
const { query } = require('../config/database');
const { authenticateToken, requireRole } = require('../middleware/auth');
const AssetApproval = require('../models/AssetApproval');

const router = express.Router();

function maskAssetName(name) {
  if (!name || name.length <= 4) return name;
  return name.slice(0, 2) + '***' + name.slice(-2);
}

function applyMask(asset, userRole) {
  const masked = { ...asset };
  if (userRole !== 'admin') {
    if (masked.sensitivity_level === 'L4') {
      masked.asset_name = maskAssetName(masked.asset_name);
    }
    if (masked.sensitivity_level === 'L3' || masked.sensitivity_level === 'L4') {
      masked.asset_description = '无权限查看';
    }
  }
  return masked;
}

router.get('/', authenticateToken, async (req, res) => {
  try {
    const { page = 1, limit = 10, assetType, sensitivityLevel } = req.query;
    const offset = (page - 1) * limit;

    let whereClause = 'WHERE 1=1';
    const params = [];

    if (assetType) {
      whereClause += ' AND a.asset_type = ?';
      params.push(assetType);
    }

    if (sensitivityLevel) {
      whereClause += ' AND a.sensitivity_level = ?';
      params.push(sensitivityLevel);
    }

    const sql = `
      SELECT a.id, a.asset_name, a.asset_type, a.sensitivity_level,
             a.owner_id, a.created_at, a.updated_at, a.is_sensitive,
             a.asset_desc_cipher as asset_description,
             u.username as owner_name
      FROM data_assets a
      LEFT JOIN users u ON a.owner_id = u.id
      ${whereClause}
      ORDER BY a.created_at DESC
      LIMIT ? OFFSET ?
    `;

    const countSql = `SELECT COUNT(*) as total FROM data_assets a ${whereClause}`;

    const [assets, countResult] = await Promise.all([
      query(sql, [...params, parseInt(limit), offset]),
      query(countSql, params)
    ]);

    const maskedAssets = assets.map(a => applyMask(a, req.user.role));

    res.json({
      message: '获取资产列表成功',
      data: maskedAssets,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total: countResult[0].total,
        pages: Math.ceil(countResult[0].total / limit)
      }
    });

  } catch (error) {
    console.error('获取资产列表错误:', error);
    res.status(500).json({
      error: '获取资产列表失败',
      code: 'GET_ASSETS_FAILED'
    });
  }
});

router.post('/', authenticateToken, requireRole(['admin', 'staff']), async (req, res) => {
  try {
    const {
      asset_name,
      asset_type,
      sensitivity_level,
      asset_description,
      is_sensitive
    } = req.body;

    if (!asset_name || !asset_type || !sensitivity_level) {
      return res.status(400).json({
        error: '资产名称、类型和密级不能为空',
        code: 'MISSING_REQUIRED_FIELDS'
      });
    }

    const sql = `
      INSERT INTO data_assets (asset_name, asset_type, sensitivity_level,
                               owner_id, is_sensitive, asset_desc_cipher, asset_desc_iv)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `;

    const result = await query(sql, [
      asset_name, asset_type, sensitivity_level,
      req.user.id, is_sensitive ? 1 : 0, asset_description || '', ''
    ]);

    res.status(201).json({
      message: '资产创建成功',
      assetId: result.insertId
    });

  } catch (error) {
    console.error('创建资产错误:', error);
    res.status(500).json({
      error: '创建资产失败',
      code: 'CREATE_ASSET_FAILED'
    });
  }
});

router.get('/:id', authenticateToken, async (req, res) => {
  try {
    const sql = `
      SELECT a.id, a.asset_name, a.asset_type, a.sensitivity_level,
             a.owner_id, a.created_at, a.updated_at, a.is_sensitive,
             a.asset_desc_cipher as asset_description,
             u.username as owner_name
      FROM data_assets a
      LEFT JOIN users u ON a.owner_id = u.id
      WHERE a.id = ?
    `;

    const assets = await query(sql, [req.params.id]);

    if (assets.length === 0) {
      return res.status(404).json({
        error: '资产不存在',
        code: 'ASSET_NOT_FOUND'
      });
    }

    const maskedAsset = applyMask(assets[0], req.user.role);

    res.json({
      message: '获取资产详情成功',
      data: maskedAsset
    });

  } catch (error) {
    console.error('获取资产详情错误:', error);
    res.status(500).json({
      error: '获取资产详情失败',
      code: 'GET_ASSET_FAILED'
    });
  }
});

router.put('/:id', authenticateToken, requireRole(['admin', 'staff']), async (req, res) => {
  try {
    const {
      asset_name,
      asset_type,
      sensitivity_level,
      asset_description,
      is_sensitive
    } = req.body;

    const proposedData = {
      asset_name,
      asset_type,
      sensitivity_level,
      asset_description: asset_description || '',
      is_sensitive: is_sensitive ? 1 : 0
    };

    if (req.user.role === 'staff') {
      const [asset] = await query(
        `SELECT asset_name, asset_type, sensitivity_level, asset_desc_cipher, is_sensitive FROM data_assets WHERE id = ?`,
        [req.params.id]
      );

      if (!asset) {
        return res.status(404).json({ error: '资产不存在', code: 'ASSET_NOT_FOUND' });
      }

      const originalData = {
        asset_name: asset.asset_name,
        asset_type: asset.asset_type,
        sensitivity_level: asset.sensitivity_level,
        asset_description: asset.asset_desc_cipher || '',
        is_sensitive: asset.is_sensitive
      };

      const approvalId = await AssetApproval.createApproval({
        assetId: req.params.id,
        requestedBy: req.user.id,
        requestType: 'edit',
        originalData,
        proposedData
      });

      return res.json({
        message: '修改申请已提交，请等待管理员审核',
        data: { approvalId }
      });
    }

    const sql = `
      UPDATE data_assets
      SET asset_name = ?, asset_type = ?, sensitivity_level = ?,
          asset_desc_cipher = ?, is_sensitive = ?, updated_at = NOW()
      WHERE id = ?
    `;

    await query(sql, [
      asset_name, asset_type, sensitivity_level,
      asset_description || '', is_sensitive ? 1 : 0, req.params.id
    ]);

    res.json({
      message: '资产更新成功'
    });

  } catch (error) {
    console.error('更新资产错误:', error);
    res.status(500).json({
      error: '更新资产失败',
      code: 'UPDATE_ASSET_FAILED'
    });
  }
});

router.delete('/:id', authenticateToken, requireRole(['admin']), async (req, res) => {
  try {
    const sql = 'DELETE FROM data_assets WHERE id = ?';
    await query(sql, [req.params.id]);

    res.json({
      message: '资产删除成功'
    });

  } catch (error) {
    console.error('删除资产错误:', error);
    res.status(500).json({
      error: '删除资产失败',
      code: 'DELETE_ASSET_FAILED'
    });
  }
});

module.exports = router;
