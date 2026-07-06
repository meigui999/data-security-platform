const { pool } = require('../config/db');
const { encryptText, decryptText } = require('../utils/crypto');
const logger = require('../utils/logger');

const shouldMaskAsset = (asset, role) => {
  // 脱敏规则：仅当非 admin 且资产敏感等级为 L4 时触发
  return role !== 'admin' && asset.sensitivity_level === 'L4';
};

const maskAssetName = (name) => {
  // 只保留首字，其余统一替换为 ***
  if (!name) return '';
  return `${name[0]}***`;
};

const withRoleScope = (req, baseSql, params = []) => {
  if (req.user.role === 'admin') {
    return { sql: baseSql, params };
  }
  return {
    sql: `${baseSql} AND owner_id = ?`,
    params: [...params, req.user.id]
  };
};

const getAssets = async (req, res) => {
  try {
    const sql = `
      SELECT id, asset_name, asset_type, sensitivity_level, owner_id, is_sensitive, asset_desc_cipher, asset_desc_iv, created_at, updated_at
      FROM data_assets
      ORDER BY created_at DESC
    `;
    const [rows] = await pool.query(sql);
    const data = rows.map((item) => {
      const asset_description = item.is_sensitive
        ? decryptText(item.asset_desc_cipher, item.asset_desc_iv)
        : (item.asset_desc_cipher || '');
      const normalized = {
        id: item.id,
        asset_name: item.asset_name,
        asset_type: item.asset_type,
        sensitivity_level: item.sensitivity_level,
        owner_id: item.owner_id,
        is_sensitive: Boolean(item.is_sensitive),
        asset_description,
        created_at: item.created_at,
        updated_at: item.updated_at
      };
      // 非管理员查看 L4 资产时，仅对资产名称做脱敏后返回
      if (!shouldMaskAsset(item, req.user.role)) return normalized;
      return {
        ...normalized,
        asset_name: maskAssetName(normalized.asset_name)
      };
    });

    // 记录数据访问日志
    if (data.length > 0) {
      await logger.logDataAccess(req.user.id, 'Asset List Query', 'Mixed', 'read');
    }

    res.json({ data });
  } catch (error) {
    res.status(500).json({ message: '获取资产列表失败', error: error.message });
  }
};

const createAsset = async (req, res) => {
  try {
    const { asset_name, asset_type, sensitivity_level, is_sensitive = false, asset_description = '' } = req.body;
    if (!asset_name || !asset_type || !sensitivity_level) {
      return res.status(400).json({ message: '资产名称、资产类型和敏感等级不能为空' });
    }

    const sensitiveFlag = Boolean(is_sensitive);
    const encrypted = sensitiveFlag
      ? encryptText(asset_description)
      : { cipherText: asset_description || '', iv: '' };

    const [result] = await pool.query(
      `
      INSERT INTO data_assets
      (asset_name, asset_type, sensitivity_level, owner_id, is_sensitive, asset_desc_cipher, asset_desc_iv)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      `,
      [asset_name, asset_type, sensitivity_level, req.user.id, sensitiveFlag ? 1 : 0, encrypted.cipherText, encrypted.iv]
    );

    await logger.logOperation(req.user.id, 'CREATE', `Asset: ${asset_name}`);

    res.status(201).json({
      message: '新增资产成功',
      data: {
        id: result.insertId,
        asset_name,
        asset_type,
        sensitivity_level,
        is_sensitive: sensitiveFlag,
        asset_description,
        owner_id: req.user.id
      }
    });
  } catch (error) {
    res.status(500).json({ message: '新增资产失败', error: error.message });
  }
};

const updateAsset = async (req, res) => {
  try {
    const { id } = req.params;
    const { asset_name, asset_type, sensitivity_level, is_sensitive = false, asset_description = '' } = req.body;

    if (!asset_name || !asset_type || !sensitivity_level) {
      return res.status(400).json({ message: '资产名称、资产类型和敏感等级不能为空' });
    }

    const sensitiveFlag = Boolean(is_sensitive);
    const encrypted = sensitiveFlag
      ? encryptText(asset_description)
      : { cipherText: asset_description || '', iv: '' };
    const scopeSql = req.user.role === 'admin' ? '' : 'AND owner_id = ?';
    const queryParams = req.user.role === 'admin'
      ? [asset_name, asset_type, sensitivity_level, sensitiveFlag ? 1 : 0, encrypted.cipherText, encrypted.iv, id]
      : [asset_name, asset_type, sensitivity_level, sensitiveFlag ? 1 : 0, encrypted.cipherText, encrypted.iv, id, req.user.id];

    const [result] = await pool.query(
      `
      UPDATE data_assets
      SET asset_name = ?, asset_type = ?, sensitivity_level = ?, is_sensitive = ?, asset_desc_cipher = ?, asset_desc_iv = ?
      WHERE id = ? ${scopeSql}
      `,
      queryParams
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: '资产不存在或无权限修改' });
    }

    await logger.logOperation(req.user.id, 'UPDATE', `Asset ID: ${id}`);

    res.json({ message: '资产更新成功' });
  } catch (error) {
    res.status(500).json({ message: '更新资产失败', error: error.message });
  }
};

const deleteAsset = async (req, res) => {
  try {
    const { id } = req.params;
    const scopeSql = req.user.role === 'admin' ? '' : ' AND owner_id = ?';
    const params = req.user.role === 'admin' ? [id] : [id, req.user.id];
    const [result] = await pool.query(`DELETE FROM data_assets WHERE id = ?${scopeSql}`, params);

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: '资产不存在或无权限删除' });
    }

    await logger.logOperation(req.user.id, 'DELETE', `Asset ID: ${id}`);

    res.json({ message: '资产删除成功' });
  } catch (error) {
    res.status(500).json({ message: '删除资产失败', error: error.message });
  }
};

const exportAssets = async (req, res) => {
  try {
    const scoped = withRoleScope(
      req,
      `
      SELECT id, asset_name, asset_type, sensitivity_level, owner_id, is_sensitive, asset_desc_cipher, asset_desc_iv, created_at
      FROM data_assets
      WHERE 1 = 1
      `,
      []
    );

    const [rows] = await pool.query(`${scoped.sql} ORDER BY id DESC`, scoped.params);
    const headers = ['id', 'asset_name', 'asset_type', 'sensitivity_level', 'owner_id', 'is_sensitive', 'asset_description', 'created_at'];
    const exportRows = rows.map((item) => ({
      id: item.id,
      asset_name: item.asset_name,
      asset_type: item.asset_type,
      sensitivity_level: item.sensitivity_level,
      owner_id: item.owner_id,
      is_sensitive: item.is_sensitive ? 1 : 0,
      asset_description: item.is_sensitive
        ? decryptText(item.asset_desc_cipher, item.asset_desc_iv)
        : (item.asset_desc_cipher || ''),
      created_at: item.created_at
    }));
    const escapeCsv = (value) => `"${String(value ?? '').replace(/"/g, '""')}"`;
    const body = exportRows.map((row) => headers.map((key) => escapeCsv(row[key])).join(',')).join('\n');
    const csv = `${headers.join(',')}\n${body}`;

    await logger.logDataAccess(req.user.id, 'Asset List Export', 'Mixed', 'export');

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="data-assets-${new Date().toISOString().slice(0, 10)}.csv"`
    );
    res.send(`\uFEFF${csv}`);
  } catch (error) {
    res.status(500).json({ message: '导出资产失败', error: error.message });
  }
};

module.exports = {
  getAssets,
  createAsset,
  updateAsset,
  deleteAsset,
  exportAssets
};
