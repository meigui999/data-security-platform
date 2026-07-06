const { pool } = require('../config/db');

const getUnhandledAlerts = async (req, res) => {
  try {
    const [rows] = await pool.query(
      `
      SELECT
        ra.id,
        ra.user_id,
        u.username AS user_name,
        ra.risk_level,
        ra.trigger_reason,
        ra.status,
        ra.created_at
      FROM risk_alerts ra
      LEFT JOIN users u ON ra.user_id = u.id
      WHERE ra.status = 'unhandled'
      ORDER BY ra.created_at DESC, ra.id DESC
      `
    );
    res.json({ data: rows });
  } catch (error) {
    res.status(500).json({ message: '获取风险预警失败', error: error.message });
  }
};

const resolveAlert = async (req, res) => {
  try {
    const { id } = req.params;
    const [result] = await pool.query(
      `
      UPDATE risk_alerts
      SET status = 'resolved'
      WHERE id = ? AND status = 'unhandled'
      `,
      [id]
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: '预警不存在或已处理' });
    }
    return res.json({ message: '预警已标记为已处理' });
  } catch (error) {
    return res.status(500).json({ message: '处理预警失败', error: error.message });
  }
};

module.exports = {
  getUnhandledAlerts,
  resolveAlert
};
