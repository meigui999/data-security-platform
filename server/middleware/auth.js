const { verifyToken } = require('../config/jwt');

// JWT 认证中间件
function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({
      error: '访问被拒绝，需要认证令牌',
      code: 'TOKEN_REQUIRED'
    });
  }

  try {
    const decoded = verifyToken(token);
    req.user = decoded;
    next();
  } catch (error) {
    return res.status(403).json({
      error: '令牌无效或已过期',
      code: 'TOKEN_INVALID'
    });
  }
}

// 权限检查中间件
function requireRole(roles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        error: '用户未认证',
        code: 'UNAUTHENTICATED'
      });
    }

    const userRole = req.user.role;
    if (!roles.includes(userRole)) {
      return res.status(403).json({
        error: '权限不足',
        code: 'INSUFFICIENT_PERMISSIONS',
        required: roles,
        current: userRole
      });
    }

    next();
  };
}

// 数据级别权限检查
function checkDataLevel(requiredLevel) {
  return (req, res, next) => {
    const userLevel = req.user.dataLevel || 'L1';
    const levelMap = { 'L1': 1, 'L2': 2, 'L3': 3, 'L4': 4 };
    
    if (levelMap[userLevel] < levelMap[requiredLevel]) {
      return res.status(403).json({
        error: '数据权限不足',
        code: 'DATA_ACCESS_DENIED',
        requiredLevel,
        userLevel
      });
    }

    next();
  };
}

module.exports = {
  authenticateToken,
  requireRole,
  checkDataLevel
};