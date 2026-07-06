const express = require('express');
const { authenticateToken, requireRole } = require('../middleware/auth');
const AssetApproval = require('../models/AssetApproval');

const router = express.Router();

router.post('/', authenticateToken, requireRole(['staff']), async (req, res) => {
  try {
    const { assetId, requestType, originalData, proposedData } = req.body;

    if (!assetId || !proposedData) {
      return res.status(400).json({ error: '资产ID和修改数据不能为空', code: 'MISSING_FIELDS' });
    }

    const approvalId = await AssetApproval.createApproval({
      assetId,
      requestedBy: req.user.id,
      requestType: requestType || 'edit',
      originalData: originalData || null,
      proposedData
    });

    res.status(201).json({
      message: '审批申请已提交，请等待管理员审核',
      data: { id: approvalId }
    });
  } catch (error) {
    console.error('创建审批错误:', error.message, error.stack);
    res.status(500).json({
      error: '提交审批失败',
      code: 'CREATE_APPROVAL_FAILED',
      detail: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
});

router.get('/', authenticateToken, requireRole(['admin']), async (req, res) => {
  try {
    const { status, page = 1, limit = 20 } = req.query;
    const result = await AssetApproval.getApprovals({
      status,
      page: parseInt(page),
      limit: parseInt(limit)
    });
    res.json({ message: '获取审批列表成功', ...result });
  } catch (error) {
    console.error('获取审批列表错误:', error.message, error.stack);
    res.status(500).json({
      error: '获取审批列表失败',
      code: 'GET_APPROVALS_FAILED',
      detail: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
});

router.get('/pending-count', authenticateToken, requireRole(['admin']), async (req, res) => {
  try {
    const count = await AssetApproval.getPendingCount();
    res.json({ message: '获取待审批数量成功', data: { count } });
  } catch (error) {
    console.error('获取待审批数量错误:', error.message, error.stack);
    res.status(500).json({
      error: '获取待审批数量失败',
      code: 'GET_PENDING_COUNT_FAILED',
      detail: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
});

router.put('/:id/approve', authenticateToken, requireRole(['admin']), async (req, res) => {
  try {
    const result = await AssetApproval.approve(req.params.id, req.user.id, req.body.comment);
    res.json(result);
  } catch (error) {
    console.error('审批通过错误:', error.message, error.stack);
    res.status(500).json({
      error: error.message || '审批操作失败',
      code: 'APPROVE_FAILED',
      detail: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
});

router.put('/:id/reject', authenticateToken, requireRole(['admin']), async (req, res) => {
  try {
    const result = await AssetApproval.reject(req.params.id, req.user.id, req.body.comment);
    res.json(result);
  } catch (error) {
    console.error('审批拒绝错误:', error.message, error.stack);
    res.status(500).json({
      error: error.message || '审批操作失败',
      code: 'REJECT_FAILED',
      detail: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
});

module.exports = router;