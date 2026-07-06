const { pool } = require('../config/db');

const auditMethods = new Set(['POST', 'PUT', 'DELETE']);

const resolveAssetId = (req) => {
  return req.params?.id || req.body?.id || req.body?.asset_id || null;
};

const resolveActionType = (req) => {
  return `${req.method} ${req.baseUrl || ''}${req.path || ''}`;
};

const auditMiddleware = (req, res, next) => {
  if (!auditMethods.has(req.method)) {
    return next();
  }

  res.on('finish', async () => {
    if (!req.user?.id) return;

    const actionType = resolveActionType(req);
    const targetAssetId = resolveAssetId(req);
    const status = res.statusCode >= 200 && res.statusCode < 400 ? 'success' : 'failed';
    const requestIp = req.headers['x-forwarded-for']?.split(',')[0]?.trim() || req.ip || '';

    try {
      await pool.query(
        `
        INSERT INTO audit_logs
        (operator_id, action_type, target_asset_id, status, request_ip, operated_at)
        VALUES (?, ?, ?, ?, ?, NOW())
        `,
        [req.user.id, actionType, targetAssetId, status, requestIp]
      );
    } catch (error) {
      console.error('审计日志写入失败:', error.message);
    }
  });

  return next();
};

module.exports = auditMiddleware;
