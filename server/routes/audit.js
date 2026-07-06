const express = require('express');
const { query } = require('../config/database');
const { authenticateToken, requireRole } = require('../middleware/auth');

const router = express.Router();

router.get('/logs', authenticateToken, requireRole(['admin', 'auditor']), async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      userId,
      assetId,
      actionType,
      startDate,
      endDate
    } = req.query;

    const offset = (page - 1) * limit;
    let whereClause = 'WHERE 1=1';
    const params = [];

    if (userId) {
      whereClause += ' AND al.operator_id = ?';
      params.push(userId);
    }

    if (assetId) {
      whereClause += ' AND al.target_asset_id = ?';
      params.push(assetId);
    }

    if (actionType) {
      whereClause += ' AND al.action_type = ?';
      params.push(actionType);
    }

    if (startDate) {
      whereClause += ' AND al.operated_at >= ?';
      params.push(startDate);
    }

    if (endDate) {
      whereClause += ' AND al.operated_at <= ?';
      params.push(endDate);
    }

    const sql = `
      SELECT al.id, al.operator_id, al.action_type, al.target_asset_id,
             al.status, al.operated_at, al.request_ip,
             u.username as operator_name,
             a.asset_name
      FROM audit_logs al
      LEFT JOIN users u ON al.operator_id = u.id
      LEFT JOIN data_assets a ON al.target_asset_id = a.id
      ${whereClause}
      ORDER BY al.operated_at DESC
      LIMIT ? OFFSET ?
    `;

    const countSql = `SELECT COUNT(*) as total FROM audit_logs al ${whereClause}`;

    const [logs, countResult] = await Promise.all([
      query(sql, [...params, parseInt(limit), offset]),
      query(countSql, params)
    ]);

    res.json({
      message: '获取审计日志成功',
      data: logs,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total: countResult[0].total,
        pages: Math.ceil(countResult[0].total / limit)
      }
    });

  } catch (error) {
    console.error('获取审计日志错误:', error);
    res.status(500).json({
      error: '获取审计日志失败',
      code: 'GET_AUDIT_LOGS_FAILED'
    });
  }
});

router.get('/risks', authenticateToken, requireRole(['admin', 'auditor']), async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      riskLevel,
      riskType,
      status
    } = req.query;

    const offset = (page - 1) * limit;
    let whereClause = 'WHERE 1=1';
    const params = [];

    if (riskLevel) {
      whereClause += ' AND r.risk_level = ?';
      params.push(riskLevel);
    }

    if (riskType) {
      whereClause += ' AND r.risk_type = ?';
      params.push(riskType);
    }

    if (status !== undefined) {
      whereClause += ' AND r.status = ?';
      params.push(status);
    }

    const sql = `
      SELECT r.id, r.risk_type, r.description, r.risk_level,
             r.triggered_at, r.user_id, r.trigger_reason, r.status, r.created_at,
             u.username as user_name
      FROM risk_alerts r
      LEFT JOIN users u ON r.user_id = u.id
      ${whereClause}
      ORDER BY r.created_at DESC
      LIMIT ? OFFSET ?
    `;

    const countSql = `SELECT COUNT(*) as total FROM risk_alerts r ${whereClause}`;

    const [risks, countResult] = await Promise.all([
      query(sql, [...params, parseInt(limit), offset]),
      query(countSql, params)
    ]);

    res.json({
      message: '获取风险告警成功',
      data: risks,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total: countResult[0].total,
        pages: Math.ceil(countResult[0].total / limit)
      }
    });

  } catch (error) {
    console.error('获取风险告警错误:', error);
    res.status(500).json({
      error: '获取风险告警失败',
      code: 'GET_RISKS_FAILED'
    });
  }
});

router.put('/risks/:id/handle', authenticateToken, requireRole(['admin', 'auditor']), async (req, res) => {
  try {
    const { status } = req.body;

    if (!['unhandled', 'resolved'].includes(status)) {
      return res.status(400).json({
        error: '状态值无效（unhandled-未处理，resolved-已处理）',
        code: 'INVALID_STATUS'
      });
    }

    const sql = `
      UPDATE risk_alerts
      SET status = ?
      WHERE id = ?
    `;

    await query(sql, [status, req.params.id]);

    res.json({
      message: '风险告警处理成功'
    });

  } catch (error) {
    console.error('处理风险告警错误:', error);
    res.status(500).json({
      error: '处理风险告警失败',
      code: 'HANDLE_RISK_FAILED'
    });
  }
});

router.get('/stats', authenticateToken, requireRole(['admin', 'auditor']), async (req, res) => {
  try {
    const { days = 7 } = req.query;

    const actionStatsSql = `
      SELECT action_type, COUNT(*) as count
      FROM audit_logs
      WHERE operated_at >= DATE_SUB(NOW(), INTERVAL ? DAY)
      GROUP BY action_type
      ORDER BY count DESC
    `;

    const riskStatsSql = `
      SELECT risk_level, COUNT(*) as count
      FROM risk_alerts
      WHERE created_at >= DATE_SUB(NOW(), INTERVAL ? DAY)
      GROUP BY risk_level
      ORDER BY risk_level
    `;

    const activeUsersSql = `
      SELECT DATE(operated_at) as date, COUNT(DISTINCT operator_id) as active_users
      FROM audit_logs
      WHERE operated_at >= DATE_SUB(NOW(), INTERVAL ? DAY)
      GROUP BY DATE(operated_at)
      ORDER BY date DESC
      LIMIT 30
    `;

    const [actionStats, riskStats, activeUsers] = await Promise.all([
      query(actionStatsSql, [days]),
      query(riskStatsSql, [days]),
      query(activeUsersSql, [days])
    ]);

    res.json({
      message: '获取统计信息成功',
      data: {
        actionStats,
        riskStats,
        activeUsers
      }
    });

  } catch (error) {
    console.error('获取统计信息错误:', error);
    res.status(500).json({
      error: '获取统计信息失败',
      code: 'GET_STATS_FAILED'
    });
  }
});

module.exports = router;
