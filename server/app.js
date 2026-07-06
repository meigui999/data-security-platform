const express = require('express');
const cors = require('cors');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

// 中间件配置
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// 审计日志中间件
const { auditLog } = require('./middleware/audit');
app.use(auditLog);

// 基础路由
app.get('/', (req, res) => {
  res.json({
    message: '数据安全平台后端服务已启动',
    version: '1.0.0',
    timestamp: new Date().toISOString()
  });
});

// 健康检查路由
app.get('/health', (req, res) => {
  res.json({
    status: 'OK',
    service: 'Data Security Platform API',
    timestamp: new Date().toISOString()
  });
});

// API 路由
app.use('/api/auth', require('./routes/auth'));
app.use('/api/users', require('./routes/users'));
app.use('/api/assets', require('./routes/assets'));
app.use('/api/policies', require('./routes/policies'));
app.use('/api/audit', require('./routes/audit'));
app.use('/api/compliance', require('./routes/compliance'));
app.use('/api/sensitive', require('./routes/sensitive'));
app.use('/api/storage', require('./routes/storage'));
app.use('/api/approvals', require('./routes/approvals'));

// 404 处理
app.use('*', (req, res) => {
  res.status(404).json({
    error: '路由不存在',
    path: req.originalUrl,
    method: req.method
  });
});

// 全局错误处理
app.use((err, req, res, next) => {
  console.error('服务器错误:', err);
  res.status(500).json({
    error: '内部服务器错误',
    message: process.env.NODE_ENV === 'development' ? err.message : '请联系系统管理员'
  });
});

// 启动服务器
app.listen(PORT, () => {
  console.log(`🚀 数据安全平台后端服务运行在端口 ${PORT}`);
  console.log(`📊 环境: ${process.env.NODE_ENV || 'development'}`);
  console.log(`⏰ 启动时间: ${new Date().toLocaleString()}`);
});

module.exports = app;