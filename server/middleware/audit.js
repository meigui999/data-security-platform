const { query } = require('../config/database');

// 审计日志中间件
function auditLog(req, res, next) {
  const originalSend = res.send;
  const startTime = Date.now();

  res.send = function(data) {
    // 记录操作日志
    if (req.user && req.method !== 'GET') {
      const operationType = getOperationType(req.method, req.route?.path);
      const operationDetail = getOperationDetail(req);
      
      logAudit({
        userId: req.user.id,
        username: req.user.username,
        operationType,
        operationDetail,
        ipAddress: req.ip || req.connection.remoteAddress,
        userAgent: req.get('User-Agent'),
        result: res.statusCode < 400 ? 1 : 0,
        responseTime: Date.now() - startTime
      }).catch(console.error);
    }

    originalSend.call(this, data);
  };

  next();
}

// 获取操作类型
function getOperationType(method, path) {
  const methodMap = {
    'POST': 'CREATE',
    'GET': 'READ', 
    'PUT': 'UPDATE',
    'DELETE': 'DELETE'
  };

  let operationType = methodMap[method] || 'OTHER';
  
  // 特殊路径处理
  if (path?.includes('login')) {
    return 'LOGIN';
  }
  if (path?.includes('download')) {
    return 'DOWNLOAD';
  }

  return operationType;
}

// 获取操作详情
function getOperationDetail(req) {
  const { method, originalUrl, params, body } = req;
  
  let detail = `${method} ${originalUrl}`;
  
  // 敏感信息过滤
  const filteredBody = { ...body };
  if (filteredBody.password) {
    filteredBody.password = '***';
  }
  if (filteredBody.token) {
    filteredBody.token = '***';
  }

  if (Object.keys(params).length > 0) {
    detail += ` | Params: ${JSON.stringify(params)}`;
  }
  
  if (Object.keys(filteredBody).length > 0 && method !== 'GET') {
    detail += ` | Body: ${JSON.stringify(filteredBody)}`;
  }

  return detail.substring(0, 1000); // 限制长度
}

// 记录审计日志
async function logAudit(logData) {
  const {
    userId,
    username,
    operationType,
    operationDetail,
    ipAddress,
    userAgent,
    result
  } = logData;

  const sql = `
    INSERT INTO audit_logs (operator_id, action_type, target_asset_id,
                           status, request_ip)
    VALUES (?, ?, ?, ?, ?)
  `;

  await query(sql, [
    userId,
    operationType,
    null,
    result ? 'SUCCESS' : 'FAILED',
    ipAddress
  ]);

  // 风险检测
  await detectRisk(logData);
}

// 风险检测
async function detectRisk(logData) {
  const { userId, operationType, ipAddress } = logData;

  // 检测异常登录
  if (operationType === 'LOGIN') {
    await detectSuspiciousLogin(userId, ipAddress);
  }

  // 检测异常操作频率
  await detectHighFrequencyOperations(userId, operationType);

  // 检测敏感数据访问
  if (operationType === 'READ' && logData.operationDetail?.includes('敏感')) {
    await createRiskAlert({
      riskLevel: 'HIGH',
      riskType: 'SENSITIVE_DATA_ACCESS',
      title: '敏感数据访问',
      description: `用户 ${logData.username} 访问了敏感数据`,
      userId,
      auditLogId: null // 这里需要获取刚插入的日志ID
    });
  }
}

// 检测可疑登录
async function detectSuspiciousLogin(userId, ipAddress) {
  const sql = `
    SELECT DISTINCT request_ip 
    FROM audit_logs 
    WHERE operator_id = ? AND action_type = 'LOGIN' 
    AND operated_at >= DATE_SUB(NOW(), INTERVAL 30 DAY)
    ORDER BY operated_at DESC 
    LIMIT 5
  `;

  const recentLogins = await query(sql, [userId]);
  const recentIPs = recentLogins.map(login => login.request_ip);

  // 如果当前IP不在最近5个登录IP中，记录风险
  if (!recentIPs.includes(ipAddress)) {
    await createRiskAlert({
      riskLevel: 'MEDIUM',
      riskType: 'SUSPICIOUS_LOGIN',
      title: '可疑登录行为',
      description: `用户从新IP地址登录: ${ipAddress}`,
      userId
    });
  }
}

// 检测高频操作
async function detectHighFrequencyOperations(userId, operationType) {
  const sql = `
    SELECT COUNT(*) as count
    FROM audit_logs
    WHERE operator_id = ? AND action_type = ?
    AND operated_at >= DATE_SUB(NOW(), INTERVAL 1 HOUR)
  `;

  const result = await query(sql, [userId, operationType]);
  const operationCount = result[0].count;

  // 定义操作频率阈值
  const thresholds = {
    'DELETE': 10,
    'CREATE': 50,
    'UPDATE': 100
  };

  const threshold = thresholds[operationType] || 200;

  if (operationCount > threshold) {
    await createRiskAlert({
      riskLevel: 'HIGH',
      riskType: 'HIGH_FREQUENCY_OPERATION',
      title: '高频操作检测',
      description: `用户在一小时内执行了 ${operationCount} 次 ${operationType} 操作`,
      userId
    });
  }
}

// 创建风险告警
async function createRiskAlert(alertData) {
  const {
    riskLevel,
    riskType,
    title,
    description,
    userId,
    assetId = null,
    auditLogId = null
  } = alertData;

  const sql = `
    INSERT INTO risks (risk_level, risk_type, title, description, 
                      user_id, asset_id, audit_log_id)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `;

  await query(sql, [
    riskLevel, riskType, title, description, 
    userId, assetId, auditLogId
  ]);
}

module.exports = {
  auditLog,
  logAudit,
  createRiskAlert
};