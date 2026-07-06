const express = require('express');
const { query } = require('../config/database');
const { authenticateToken, requireRole } = require('../middleware/auth');
const ComplianceGap = require('../models/ComplianceGap');

const router = express.Router();

router.get('/check', authenticateToken, requireRole(['admin', 'auditor']), async (req, res) => {
  try {
    const unencryptedL4Sql = `
      SELECT COUNT(*) as count
      FROM data_assets
      WHERE sensitivity_level = 'L4' AND (asset_desc_cipher IS NULL OR asset_desc_cipher = '')
    `;

    const staffAccessSql = `
      SELECT COUNT(*) as count
      FROM data_access_log dal
      JOIN users u ON dal.user_id = u.id
      WHERE u.role = 'staff' AND dal.data_level IN ('L3', 'L4')
    `;

    const totalAssetsSql = `SELECT COUNT(*) as count FROM data_assets`;
    const totalRisksSql = `SELECT COUNT(*) as count FROM risk_alerts WHERE status = 'unhandled'`;

    const [unencryptedL4, staffAccess, totalAssets, totalRisks] = await Promise.all([
      query(unencryptedL4Sql),
      query(staffAccessSql),
      query(totalAssetsSql),
      query(totalRisksSql)
    ]);

    const unencryptedCount = unencryptedL4[0].count;
    const staffAccessCount = staffAccess[0].count;
    const totalAssetsCount = totalAssets[0].count;
    const pendingRiskCount = totalRisks[0].count;

    let score = 100;
    if (totalAssetsCount > 0) {
      score -= Math.min(30, (unencryptedCount / totalAssetsCount) * 100);
    }
    score -= Math.min(20, staffAccessCount * 5);
    score -= Math.min(20, pendingRiskCount * 3);
    score = Math.max(0, Math.round(score));

    const pendingRisks = [];
    if (unencryptedCount > 0) {
      pendingRisks.push(`发现 ${unencryptedCount} 个 L4 级别未加密资产，存在数据泄露风险`);
    }
    if (staffAccessCount > 0) {
      pendingRisks.push(`检测到 ${staffAccessCount} 次普通员工访问高敏感数据的行为`);
    }
    if (pendingRiskCount > 0) {
      pendingRisks.push(`系统存在 ${pendingRiskCount} 个未处理的风险告警`);
    }

    res.json({
      message: '合规自检完成',
      summary: {
        score,
        pendingRiskCount
      },
      checks: {
        unencryptedL4Assets: { count: unencryptedCount, rows: [] },
        staffSensitiveAccessAttempts: { count: staffAccessCount, rows: [] },
        roleDistribution: null
      },
      pendingRisks
    });

  } catch (error) {
    console.error('合规自检错误:', error);
    res.status(500).json({
      error: '合规自检失败',
      code: 'COMPLIANCE_CHECK_FAILED'
    });
  }
});

router.get('/checklist', authenticateToken, requireRole(['admin', 'auditor']), async (req, res) => {
  try {
    const checklist = await ComplianceGap.getChecklistByCategory()
    res.json({
      message: '获取合规自查清单成功',
      data: checklist
    })
  } catch (error) {
    console.error('获取合规自查清单错误:', error.message, error.stack)
    res.status(500).json({
      error: '获取合规自查清单失败',
      code: 'GET_CHECKLIST_FAILED',
      detail: process.env.NODE_ENV === 'development' ? error.message : undefined
    })
  }
})

router.post('/scan', authenticateToken, requireRole(['admin', 'auditor']), async (req, res) => {
  try {
    const userId = req.user.id
    const result = await ComplianceGap.runScan(userId)
    res.json({
      message: '合规扫描完成',
      data: result
    })
  } catch (error) {
    console.error('合规扫描错误:', error.message, error.stack)
    res.status(500).json({
      error: '合规扫描失败',
      code: 'SCAN_FAILED',
      detail: process.env.NODE_ENV === 'development' ? error.message : undefined
    })
  }
})

router.get('/scan-results/:scanId', authenticateToken, requireRole(['admin', 'auditor']), async (req, res) => {
  try {
    const results = await ComplianceGap.getScanResults(req.params.scanId)
    res.json({
      message: '获取扫描结果成功',
      data: results
    })
  } catch (error) {
    console.error('获取扫描结果错误:', error.message, error.stack)
    res.status(500).json({
      error: '获取扫描结果失败',
      code: 'GET_SCAN_RESULTS_FAILED',
      detail: process.env.NODE_ENV === 'development' ? error.message : undefined
    })
  }
})

router.put('/scan-results/:id', authenticateToken, requireRole(['admin', 'auditor']), async (req, res) => {
  try {
    const { status, finding, evidence, risk_level } = req.body
    const updates = {}
    if (status !== undefined) updates.status = status
    if (finding !== undefined) updates.finding = finding
    if (evidence !== undefined) updates.evidence = evidence
    if (risk_level !== undefined) updates.risk_level = risk_level

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: '请提供要更新的字段', code: 'NO_UPDATES' })
    }

    const result = await ComplianceGap.updateScanResult(req.params.id, updates)
    if (!result) {
      return res.status(404).json({ error: '扫描结果不存在', code: 'SCAN_RESULT_NOT_FOUND' })
    }
    res.json({ message: '扫描结果更新成功', data: result })
  } catch (error) {
    console.error('更新扫描结果错误:', error.message, error.stack)
    res.status(500).json({
      error: '更新扫描结果失败',
      code: 'UPDATE_SCAN_RESULT_FAILED',
      detail: process.env.NODE_ENV === 'development' ? error.message : undefined
    })
  }
})

router.get('/scan-history', authenticateToken, requireRole(['admin', 'auditor']), async (req, res) => {
  try {
    const { page = 1, limit = 10 } = req.query
    const result = await ComplianceGap.getScanHistory(parseInt(page), parseInt(limit))
    res.json({
      message: '获取扫描历史成功',
      data: result.scans,
      pagination: result.pagination
    })
  } catch (error) {
    console.error('获取扫描历史错误:', error.message, error.stack)
    res.status(500).json({
      error: '获取扫描历史失败',
      code: 'GET_SCAN_HISTORY_FAILED',
      detail: process.env.NODE_ENV === 'development' ? error.message : undefined
    })
  }
})

router.post('/reports/generate', authenticateToken, requireRole(['admin', 'auditor']), async (req, res) => {
  try {
    const { scanId, reportName } = req.body
    if (!scanId) {
      return res.status(400).json({ error: '请提供扫描批次ID', code: 'SCAN_ID_REQUIRED' })
    }
    const userId = req.user.id
    const report = await ComplianceGap.generateReport(scanId, userId, reportName)
    res.json({
      message: '合规差距报告生成成功',
      data: report
    })
  } catch (error) {
    console.error('生成合规差距报告错误:', error.message, error.stack)
    res.status(500).json({
      error: '生成合规差距报告失败',
      code: 'GENERATE_REPORT_FAILED',
      detail: process.env.NODE_ENV === 'development' ? error.message : undefined
    })
  }
})

router.get('/reports', authenticateToken, requireRole(['admin', 'auditor']), async (req, res) => {
  try {
    const { page = 1, limit = 10 } = req.query
    const result = await ComplianceGap.getReports(parseInt(page), parseInt(limit))
    res.json({
      message: '获取报告列表成功',
      data: result.reports,
      pagination: result.pagination
    })
  } catch (error) {
    console.error('获取报告列表错误:', error.message, error.stack)
    res.status(500).json({
      error: '获取报告列表失败',
      code: 'GET_REPORTS_FAILED',
      detail: process.env.NODE_ENV === 'development' ? error.message : undefined
    })
  }
})

router.get('/reports/:id', authenticateToken, requireRole(['admin', 'auditor']), async (req, res) => {
  try {
    const report = await ComplianceGap.getReportById(req.params.id)
    if (!report) {
      return res.status(404).json({ error: '报告不存在', code: 'REPORT_NOT_FOUND' })
    }
    res.json({
      message: '获取报告详情成功',
      data: report
    })
  } catch (error) {
    console.error('获取报告详情错误:', error.message, error.stack)
    res.status(500).json({
      error: '获取报告详情失败',
      code: 'GET_REPORT_FAILED',
      detail: process.env.NODE_ENV === 'development' ? error.message : undefined
    })
  }
})

module.exports = router;
