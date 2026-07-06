const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { authenticateToken, requireRole } = require('../middleware/auth');
const AssetStorage = require('../models/AssetStorage');

const router = express.Router();

const UPLOAD_DIR = path.join(__dirname, '..', 'uploads');
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const dateDir = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const dir = path.join(UPLOAD_DIR, dateDir);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    const ext = path.extname(file.originalname);
    cb(null, uniqueSuffix + ext);
  }
});

const fileFilter = (req, file, cb) => {
  const allowedMimes = [
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/msword'
  ];
  const allowedExts = ['.xlsx', '.xls', '.docx', '.doc'];
  const ext = path.extname(file.originalname).toLowerCase();

  if (allowedMimes.includes(file.mimetype) || allowedExts.includes(ext)) {
    cb(null, true);
  } else {
    cb(new Error('仅支持 Excel (.xlsx/.xls) 和 Word (.docx/.doc) 文件'), false);
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 50 * 1024 * 1024 }
});

router.post('/upload', authenticateToken, requireRole(['admin', 'staff']), upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: '请选择要上传的文件', code: 'NO_FILE' });
    }

    const ext = path.extname(req.file.originalname).toLowerCase();
    const fileType = ['.xlsx', '.xls'].includes(ext) ? 'excel' : 'word';

    const fileId = await AssetStorage.uploadFile({
      assetId: req.body.assetId || null,
      fileName: req.body.fileName || req.file.originalname,
      fileType,
      filePath: req.file.path,
      fileSize: req.file.size,
      originalName: req.file.originalname,
      mimeType: req.file.mimetype,
      createdBy: req.user.id
    });

    res.status(201).json({
      message: '文件上传成功',
      data: { id: fileId, fileName: req.body.fileName || req.file.originalname, fileType }
    });
  } catch (error) {
    console.error('文件上传错误:', error.message, error.stack);
    res.status(500).json({
      error: '文件上传失败',
      code: 'UPLOAD_FAILED',
      detail: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
});

router.post('/database-table', authenticateToken, requireRole(['admin', 'staff']), async (req, res) => {
  try {
    const { assetId, tableName, host, port, database, tableSchema, columns, description } = req.body;

    if (!tableName) {
      return res.status(400).json({ error: '表名称为必填项', code: 'MISSING_FIELDS' });
    }

    const tableConfig = {
      host: host || '',
      port: port || 3306,
      database: database || '',
      tableSchema: tableSchema || '',
      columns: columns || [],
      description: description || ''
    };

    const fileId = await AssetStorage.addDatabaseTable({
      assetId: assetId || null,
      tableName,
      tableConfig,
      createdBy: req.user.id
    });

    res.status(201).json({
      message: '数据库表添加成功',
      data: { id: fileId, tableName, fileType: 'database_table' }
    });
  } catch (error) {
    console.error('添加数据库表错误:', error.message, error.stack);
    res.status(500).json({
      error: '添加数据库表失败',
      code: 'ADD_TABLE_FAILED',
      detail: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
});

router.get('/files/by-asset/:assetId', authenticateToken, async (req, res) => {
  try {
    const files = await AssetStorage.getFilesByAssetId(req.params.assetId, req.user.role);
    res.json({ message: '获取关联文件成功', data: files });
  } catch (error) {
    console.error('获取关联文件错误:', error.message, error.stack);
    res.status(500).json({
      error: '获取关联文件失败',
      code: 'GET_ASSET_FILES_FAILED',
      detail: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
});

router.get('/files', authenticateToken, async (req, res) => {
  try {
    const { fileType, page = 1, limit = 20 } = req.query;
    const result = await AssetStorage.getFiles({
      fileType,
      page,
      limit,
      userRole: req.user.role,
      userId: req.user.id
    });

    res.json({
      message: '获取文件列表成功',
      data: result.files,
      pagination: result.pagination
    });
  } catch (error) {
    console.error('获取文件列表错误:', error.message, error.stack);
    res.status(500).json({
      error: '获取文件列表失败',
      code: 'GET_FILES_FAILED',
      detail: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
});

router.get('/files/:id', authenticateToken, async (req, res) => {
  try {
    const file = await AssetStorage.getFileById(req.params.id, req.user.role);

    if (!file) {
      return res.status(404).json({ error: '文件不存在', code: 'FILE_NOT_FOUND' });
    }

    if (file.accessDenied) {
      return res.status(403).json({ error: '无权查看此文件', code: 'ACCESS_DENIED' });
    }

    res.json({ message: '获取文件详情成功', data: file });
  } catch (error) {
    console.error('获取文件详情错误:', error.message, error.stack);
    res.status(500).json({
      error: '获取文件详情失败',
      code: 'GET_FILE_FAILED',
      detail: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
});

router.get('/files/:id/download', authenticateToken, async (req, res) => {
  try {
    const file = await AssetStorage.getFileById(req.params.id, req.user.role);

    if (!file) {
      return res.status(404).json({ error: '文件不存在', code: 'FILE_NOT_FOUND' });
    }

    if (file.accessDenied || !file.canDownload) {
      return res.status(403).json({ error: '无权下载此文件', code: 'DOWNLOAD_DENIED' });
    }

    if (!file.file_path || !fs.existsSync(file.file_path)) {
      return res.status(404).json({ error: '文件不存在于服务器', code: 'FILE_MISSING' });
    }

    res.download(file.file_path, file.original_name || file.file_name);
  } catch (error) {
    console.error('文件下载错误:', error.message, error.stack);
    res.status(500).json({
      error: '文件下载失败',
      code: 'DOWNLOAD_FAILED',
      detail: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
});

router.put('/files/:id', authenticateToken, requireRole(['admin', 'staff']), async (req, res) => {
  try {
    const { fileName, assetId } = req.body;
    await AssetStorage.updateFile(req.params.id, { fileName, assetId });
    res.json({ message: '文件更新成功' });
  } catch (error) {
    console.error('更新文件错误:', error.message, error.stack);
    res.status(500).json({
      error: '更新文件失败',
      code: 'UPDATE_FILE_FAILED',
      detail: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
});

router.delete('/files/:id', authenticateToken, requireRole(['admin']), async (req, res) => {
  try {
    const deleted = await AssetStorage.deleteFile(req.params.id);
    if (!deleted) {
      return res.status(404).json({ error: '文件不存在', code: 'FILE_NOT_FOUND' });
    }
    res.json({ message: '文件删除成功' });
  } catch (error) {
    console.error('删除文件错误:', error.message, error.stack);
    res.status(500).json({
      error: '删除文件失败',
      code: 'DELETE_FILE_FAILED',
      detail: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
});

router.get('/files/:id/permissions', authenticateToken, requireRole(['admin']), async (req, res) => {
  try {
    const permissions = await AssetStorage.getPermissions(req.params.id);
    res.json({ message: '获取权限成功', data: permissions });
  } catch (error) {
    console.error('获取权限错误:', error.message, error.stack);
    res.status(500).json({
      error: '获取权限失败',
      code: 'GET_PERMISSIONS_FAILED',
      detail: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
});

router.put('/files/:id/permissions', authenticateToken, requireRole(['admin']), async (req, res) => {
  try {
    const { permissions } = req.body;
    if (!permissions || !Array.isArray(permissions)) {
      return res.status(400).json({ error: '权限配置格式不正确', code: 'INVALID_PERMISSIONS' });
    }
    await AssetStorage.updatePermissions(req.params.id, permissions);
    res.json({ message: '权限更新成功' });
  } catch (error) {
    console.error('更新权限错误:', error.message, error.stack);
    res.status(500).json({
      error: '更新权限失败',
      code: 'UPDATE_PERMISSIONS_FAILED',
      detail: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
});

router.get('/statistics', authenticateToken, async (req, res) => {
  try {
    const stats = await AssetStorage.getStatistics();
    res.json({ message: '获取统计成功', data: stats });
  } catch (error) {
    console.error('获取统计错误:', error.message, error.stack);
    res.status(500).json({
      error: '获取统计失败',
      code: 'GET_STATS_FAILED',
      detail: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
});

module.exports = router;