const { pool } = require('../config/db');
const { evaluateRiskByAuditLog } = require('../utils/riskEngine');

const methodToAction = {
  POST: '新增',
  PUT: '修改',
  DELETE: '删除'
};

const resolveActionType = (req) => {
  if (req.method === 'GET' && req.path === '/export') {
    return '导出';
  }
  return methodToAction[req.method] || '';
};

const resolveTargetAssetId = (req) => {
  return req.params?.id || req.body?.id || req.body?.asset_id || null;
};

const resolveRequestIp = (req) => {
  const forwarded = req.headers['x-forwarded-for'];
  if (forwarded) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || '';
};

const resolveAssetSnapshot = async (req, targetAssetId) => {
  if (targetAssetId) {
    const [rows] = await pool.query(
      `
      SELECT id, asset_name, sensitivity_level
      FROM data_assets
      WHERE id = ?
      LIMIT 1
      `,
      [targetAssetId]
    );
    return rows[0] || null;
  }
  if (req.body?.asset_name && req.body?.sensitivity_level) {
    return {
      id: null,
      asset_name: req.body.asset_name,
      sensitivity_level: req.body.sensitivity_level
    };
  }
  return null;
};

const auditLogger = async (req, res, next) => {
  const actionType = resolveActionType(req);
  if (!actionType) {
    return next();
  }
  let assetSnapshot = null;
  const operatorId = req.user?.id || null;
  const targetAssetId = resolveTargetAssetId(req);
  const requestIp = resolveRequestIp(req);
  try {
    assetSnapshot = await resolveAssetSnapshot(req, targetAssetId);
  } catch (error) {
    console.error('审计资产快照读取失败:', error.message);
  }

  res.on('finish', async () => {
    if (!operatorId) return;

    const status = res.statusCode >= 200 && res.statusCode < 400 ? 'success' : 'failed';
    const operatedAt = new Date();
    try {
      await pool.query(
        `
        INSERT INTO audit_logs
        (operator_id, action_type, target_asset_id, status, request_ip, operated_at)
        VALUES (?, ?, ?, ?, ?, NOW())
        `,
        [operatorId, actionType, targetAssetId, status, requestIp]
      );
      await evaluateRiskByAuditLog({
        operator_id: operatorId,
        operator_role: req.user?.role || '',
        action_type: actionType,
        target_asset_id: targetAssetId,
        asset_snapshot: assetSnapshot,
        request_ip: requestIp,
        status,
        operated_at: operatedAt
      });
    } catch (error) {
      console.error('审计日志写入失败:', error.message);
    }
  });

  return next();
};

module.exports = auditLogger;
