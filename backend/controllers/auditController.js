const { pool } = require('../config/db');

const getAuditLogs = async (req, res) => {
  try {
    const { actionType = '' } = req.query;
    let sql = `
      SELECT
        a.id,
        a.operator_id,
        u.username AS operator_name,
        a.action_type,
        a.target_asset_id,
        da.asset_name AS target_asset_name,
        a.status,
        a.request_ip,
        a.operated_at
      FROM audit_logs a
      LEFT JOIN users u ON a.operator_id = u.id
      LEFT JOIN data_assets da ON a.target_asset_id = da.id
      WHERE 1 = 1
    `;
    const params = [];

    if (actionType.trim()) {
      sql += ' AND a.action_type = ?';
      params.push(actionType.trim());
    }

    sql += ' ORDER BY a.operated_at DESC, a.id DESC';

    const [rows] = await pool.query(sql, params);
    res.json({ data: rows });
  } catch (error) {
    res.status(500).json({ message: '获取审计日志失败', error: error.message });
  }
};

const getLoginLogs = async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM login_log ORDER BY login_time DESC');
    res.json({ data: rows });
  } catch (error) {
    res.status(500).json({ message: 'Failed to get login logs', error: error.message });
  }
};

const getOperationLogs = async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM operation_log ORDER BY operation_time DESC');
    res.json({ data: rows });
  } catch (error) {
    res.status(500).json({ message: 'Failed to get operation logs', error: error.message });
  }
};

const getDataAccessLogs = async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM data_access_log ORDER BY access_time DESC');
    res.json({ data: rows });
  } catch (error) {
    res.status(500).json({ message: 'Failed to get data access logs', error: error.message });
  }
};

const getPermissionLogs = async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM permission_log ORDER BY change_time DESC');
    res.json({ data: rows });
  } catch (error) {
    res.status(500).json({ message: 'Failed to get permission logs', error: error.message });
  }
};

module.exports = {
  getAuditLogs,
  getLoginLogs,
  getOperationLogs,
  getDataAccessLogs,
  getPermissionLogs
};
