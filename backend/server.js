const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const dotenv = require('dotenv');
const { testDbConnection, ensureRuntimeSchema } = require('./config/db');

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT || 3000);

app.use(cors());
app.use(helmet());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use('/api/auth', require('./routes/auth'));
app.use('/api/assets', require('./routes/assetRoutes'));
app.use('/api/audit-logs', require('./routes/auditRoutes'));
app.use('/api/compliance', require('./routes/complianceRoutes'));
app.use('/api/alerts', require('./routes/alertRoutes'));

app.get('/', (req, res) => {
  res.json({
    message: '数据安全合规管理平台后端服务已启动',
    timestamp: new Date().toISOString()
  });
});

app.get('/health', async (req, res) => {
  try {
    await testDbConnection();
    res.json({
      status: 'OK',
      db: 'connected',
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    res.status(500).json({
      status: 'ERROR',
      db: 'disconnected',
      message: error.message
    });
  }
});

const startServer = async () => {
  await ensureRuntimeSchema();
  app.listen(PORT, () => {
    console.log(`Server is running on http://localhost:${PORT}`);
  });
};

startServer().catch((error) => {
  console.error('服务启动失败:', error.message);
  process.exit(1);
});
