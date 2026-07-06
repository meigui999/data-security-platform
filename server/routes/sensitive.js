const express = require('express')
const { authenticateToken, requireRole } = require('../middleware/auth')
const SensitiveData = require('../models/SensitiveData')

const router = express.Router()

router.get('/rules', authenticateToken, requireRole(['admin', 'auditor']), async (req, res) => {
  try {
    const { category } = req.query
    const rules = await SensitiveData.getRules(category || null)
    res.json({ message: '获取规则列表成功', data: rules })
  } catch (error) {
    console.error('获取规则列表错误:', error.message, error.stack)
    res.status(500).json({
      error: '获取规则列表失败',
      code: 'GET_RULES_FAILED',
      detail: process.env.NODE_ENV === 'development' ? error.message : undefined
    })
  }
})

router.get('/rules/all', authenticateToken, requireRole(['admin', 'auditor']), async (req, res) => {
  try {
    const rules = await SensitiveData.getAllRules()
    res.json({ message: '获取全部规则成功', data: rules })
  } catch (error) {
    console.error('获取全部规则错误:', error.message, error.stack)
    res.status(500).json({
      error: '获取全部规则失败',
      code: 'GET_ALL_RULES_FAILED',
      detail: process.env.NODE_ENV === 'development' ? error.message : undefined
    })
  }
})

router.post('/rules', authenticateToken, requireRole(['admin']), async (req, res) => {
  try {
    const { ruleName, category, pattern, description, example } = req.body
    if (!ruleName || !category || !pattern) {
      return res.status(400).json({ error: '规则名称、分类和正则表达式为必填项', code: 'MISSING_FIELDS' })
    }
    try {
      new RegExp(pattern)
    } catch (e) {
      return res.status(400).json({ error: '正则表达式格式不正确', code: 'INVALID_REGEX' })
    }
    const rule = await SensitiveData.addCustomRule({ ruleName, category, pattern, description, example })
    res.json({ message: '自定义规则添加成功', data: rule })
  } catch (error) {
    console.error('添加规则错误:', error.message, error.stack)
    res.status(500).json({
      error: '添加规则失败',
      code: 'ADD_RULE_FAILED',
      detail: process.env.NODE_ENV === 'development' ? error.message : undefined
    })
  }
})

router.put('/rules/:id', authenticateToken, requireRole(['admin']), async (req, res) => {
  try {
    const updated = await SensitiveData.updateRule(req.params.id, req.body)
    if (!updated) {
      return res.status(404).json({ error: '规则不存在或不可修改', code: 'RULE_NOT_FOUND' })
    }
    res.json({ message: '规则更新成功' })
  } catch (error) {
    console.error('更新规则错误:', error.message, error.stack)
    res.status(500).json({
      error: '更新规则失败',
      code: 'UPDATE_RULE_FAILED',
      detail: process.env.NODE_ENV === 'development' ? error.message : undefined
    })
  }
})

router.delete('/rules/:id', authenticateToken, requireRole(['admin']), async (req, res) => {
  try {
    const deleted = await SensitiveData.deleteRule(req.params.id)
    if (!deleted) {
      return res.status(404).json({ error: '规则不存在或不可删除', code: 'RULE_NOT_FOUND' })
    }
    res.json({ message: '规则删除成功' })
  } catch (error) {
    console.error('删除规则错误:', error.message, error.stack)
    res.status(500).json({
      error: '删除规则失败',
      code: 'DELETE_RULE_FAILED',
      detail: process.env.NODE_ENV === 'development' ? error.message : undefined
    })
  }
})

router.put('/rules/:id/toggle', authenticateToken, requireRole(['admin']), async (req, res) => {
  try {
    const { isActive } = req.body
    const updated = await SensitiveData.toggleRule(req.params.id, isActive)
    if (!updated) {
      return res.status(404).json({ error: '规则不存在', code: 'RULE_NOT_FOUND' })
    }
    res.json({ message: `规则已${isActive ? '启用' : '禁用'}` })
  } catch (error) {
    console.error('切换规则状态错误:', error.message, error.stack)
    res.status(500).json({
      error: '切换规则状态失败',
      code: 'TOGGLE_RULE_FAILED',
      detail: process.env.NODE_ENV === 'development' ? error.message : undefined
    })
  }
})

router.post('/scan', authenticateToken, requireRole(['admin', 'auditor']), async (req, res) => {
  try {
    const { ruleIds } = req.body
    const userId = req.user.id
    const result = await SensitiveData.runScan(userId, ruleIds || null)
    res.json({ message: '敏感数据扫描完成', data: result })
  } catch (error) {
    console.error('敏感数据扫描错误:', error.message, error.stack)
    res.status(500).json({
      error: '敏感数据扫描失败',
      code: 'SCAN_FAILED',
      detail: process.env.NODE_ENV === 'development' ? error.message : undefined
    })
  }
})

router.get('/scan-results/:scanId', authenticateToken, requireRole(['admin', 'auditor']), async (req, res) => {
  try {
    const results = await SensitiveData.getScanResults(req.params.scanId)
    res.json({ message: '获取扫描结果成功', data: results })
  } catch (error) {
    console.error('获取扫描结果错误:', error.message, error.stack)
    res.status(500).json({
      error: '获取扫描结果失败',
      code: 'GET_SCAN_RESULTS_FAILED',
      detail: process.env.NODE_ENV === 'development' ? error.message : undefined
    })
  }
})

router.get('/scan-history', authenticateToken, requireRole(['admin', 'auditor']), async (req, res) => {
  try {
    const { page = 1, limit = 10 } = req.query
    const result = await SensitiveData.getScanHistory(parseInt(page), parseInt(limit))
    res.json({ message: '获取扫描历史成功', data: result.scans, pagination: result.pagination })
  } catch (error) {
    console.error('获取扫描历史错误:', error.message, error.stack)
    res.status(500).json({
      error: '获取扫描历史失败',
      code: 'GET_SCAN_HISTORY_FAILED',
      detail: process.env.NODE_ENV === 'development' ? error.message : undefined
    })
  }
})

router.get('/statistics', authenticateToken, requireRole(['admin', 'auditor']), async (req, res) => {
  try {
    const stats = await SensitiveData.getStatistics()
    res.json({ message: '获取统计数据成功', data: stats })
  } catch (error) {
    console.error('获取统计数据错误:', error.message, error.stack)
    res.status(500).json({
      error: '获取统计数据失败',
      code: 'GET_STATS_FAILED',
      detail: process.env.NODE_ENV === 'development' ? error.message : undefined
    })
  }
})

module.exports = router