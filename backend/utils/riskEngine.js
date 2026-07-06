const { pool } = require('../config/db');

const isSensitiveTime = (operatedAt) => {
  const date = operatedAt ? new Date(operatedAt) : new Date();
  const hour = date.getHours();
  return hour >= 23 || hour < 6;
};

const isDeleteAction = (actionType = '') => {
  return actionType.includes('删除') || actionType.toUpperCase().includes('DELETE');
};

const isExportAction = (actionType = '') => {
  return actionType.includes('导出') || actionType.toLowerCase().includes('export');
};

const createRiskAlert = async (alert) => {
  await pool.query(
    `
    INSERT INTO risk_alerts
    (user_id, risk_level, trigger_reason, status, created_at)
    VALUES (?, ?, ?, 'unhandled', NOW())
    `,
    [alert.userId, alert.riskLevel, alert.triggerReason]
  );
};

const evaluateRiskByAuditLog = async (auditLog) => {
  if (!auditLog?.operator_id) {
    return;
  }

  let asset = auditLog.asset_snapshot || null;
  if (!asset && auditLog.target_asset_id) {
    const [assetRows] = await pool.query(
      `
      SELECT id, asset_name, sensitivity_level
      FROM data_assets
      WHERE id = ?
      LIMIT 1
      `,
      [auditLog.target_asset_id]
    );
    asset = assetRows[0] || null;
  }
  if (!asset) {
    return;
  }

  const alerts = [];
  const isL3OrL4 = ['L3', 'L4'].includes(asset.sensitivity_level);
  if (isSensitiveTime(auditLog.operated_at) && isL3OrL4) {
    alerts.push({
      userId: auditLog.operator_id,
      riskLevel: 'high',
      triggerReason: `敏感时段操作高敏资产：用户#${auditLog.operator_id} 在 ${auditLog.operated_at} 对资产[${asset.asset_name}]执行了${auditLog.action_type}`
    });
  }

  const isL4 = asset.sensitivity_level === 'L4';
  const isRiskAction = isDeleteAction(auditLog.action_type) || isExportAction(auditLog.action_type);
  if (isL4 && isRiskAction && auditLog.operator_role !== 'admin') {
    alerts.push({
      userId: auditLog.operator_id,
      riskLevel: 'critical',
      triggerReason: `疑似越权高危操作：非管理员用户#${auditLog.operator_id} 对L4资产[${asset.asset_name}]执行了${auditLog.action_type}`
    });
  }

  for (const alert of alerts) {
    await createRiskAlert(alert);
  }
};

module.exports = {
  evaluateRiskByAuditLog
};
