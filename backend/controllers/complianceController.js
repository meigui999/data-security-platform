const { pool } = require('../config/db');

const sensitiveTypes = new Set(
  (process.env.SENSITIVE_ASSET_TYPES || '客户资料')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
);

const buildRoleDistributionAssessment = (distributionRows) => {
  const distribution = {
    admin: 0,
    staff: 0,
    auditor: 0
  };

  distributionRows.forEach((row) => {
    distribution[row.role] = Number(row.count || 0);
  });

  const total = distribution.admin + distribution.staff + distribution.auditor;
  const issues = [];

  if (distribution.admin === 0) {
    issues.push('当前系统没有管理员账号');
  }
  if (distribution.auditor === 0) {
    issues.push('当前系统没有审计员账号');
  }
  if (distribution.staff === 0) {
    issues.push('当前系统没有普通员工账号');
  }
  if (total > 0 && distribution.admin / total > 0.4) {
    issues.push('管理员账号占比过高，建议最小权限化');
  }

  return {
    distribution,
    totalUsers: total,
    isReasonable: issues.length === 0,
    issues
  };
};

const getComplianceCheck = async (req, res) => {
  try {
    const sensitiveTypeList = Array.from(sensitiveTypes);
    const placeholders = sensitiveTypeList.map(() => '?').join(',');
    const sensitiveTypeFilter = sensitiveTypeList.length > 0
      ? ` OR asset_type IN (${placeholders})`
      : '';

    const [unencryptedL4Rows] = await pool.query(
      `
      SELECT id, asset_name, asset_type, sensitivity_level
      FROM data_assets
      WHERE sensitivity_level = 'L4'
        AND (
          is_sensitive = 0
          OR asset_desc_cipher IS NULL OR asset_desc_cipher = ''
          OR asset_desc_iv IS NULL OR asset_desc_iv = ''
        )
      ORDER BY id DESC
      `
    );

    const [staffSensitiveAttemptsRows] = await pool.query(
      `
      SELECT
        a.id,
        a.operator_id,
        u.username AS operator_name,
        a.action_type,
        a.target_asset_id,
        a.status,
        a.request_ip,
        a.operated_at
      FROM audit_logs a
      INNER JOIN users u ON a.operator_id = u.id
      INNER JOIN data_assets d ON a.target_asset_id = d.id
      WHERE u.role = 'staff'
        AND (d.sensitivity_level = 'L4' ${sensitiveTypeFilter})
      ORDER BY a.id DESC
      LIMIT 50
      `,
      sensitiveTypeList
    );

    const [roleDistributionRows] = await pool.query(
      `
      SELECT role, COUNT(*) AS count
      FROM users
      GROUP BY role
      `
    );

    const roleAssessment = buildRoleDistributionAssessment(roleDistributionRows);

    const pendingRisks = [];
    if (unencryptedL4Rows.length > 0) {
      pendingRisks.push(`发现 ${unencryptedL4Rows.length} 条 L4 资产未开启加密`);
    }
    if (staffSensitiveAttemptsRows.length > 0) {
      pendingRisks.push(`发现 ${staffSensitiveAttemptsRows.length} 条普通员工访问敏感数据记录`);
    }
    roleAssessment.issues.forEach((issue) => pendingRisks.push(issue));

    let score = 100;
    score -= Math.min(40, unencryptedL4Rows.length * 10);
    score -= Math.min(30, staffSensitiveAttemptsRows.length * 2);
    score -= Math.min(30, roleAssessment.issues.length * 10);
    score = Math.max(0, score);

    res.json({
      summary: {
        score,
        pendingRiskCount: pendingRisks.length
      },
      checks: {
        unencryptedL4Assets: {
          count: unencryptedL4Rows.length,
          rows: unencryptedL4Rows
        },
        staffSensitiveAccessAttempts: {
          count: staffSensitiveAttemptsRows.length,
          rows: staffSensitiveAttemptsRows
        },
        roleDistribution: roleAssessment
      },
      pendingRisks
    });
  } catch (error) {
    res.status(500).json({ message: '执行合规自检失败', error: error.message });
  }
};

module.exports = {
  getComplianceCheck
};
