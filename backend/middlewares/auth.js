const jwt = require('jsonwebtoken');

const rolePermissions = {
  admin: new Set(['view', 'edit', 'delete', 'export', 'audit']),
  staff: new Set(['view', 'edit']),
  auditor: new Set(['view', 'audit'])
};

const auth = (req, res, next) => {
  const authorization = req.headers.authorization || '';
  const [type, token] = authorization.split(' ');

  if (type !== 'Bearer' || !token) {
    return res.status(401).json({ message: '未授权访问，请先登录' });
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    req.user = payload;
    return next();
  } catch (error) {
    return res.status(401).json({ message: 'Token 无效或已过期' });
  }
};

const checkPermission = (requiredAction) => (req, res, next) => {
  const role = req.user?.role;
  const permissions = rolePermissions[role] || new Set();

  if (!permissions.has(requiredAction)) {
    return res.status(403).json({ message: '当前角色无权限执行该操作' });
  }

  return next();
};

const checkRole = (allowedRoles = []) => (req, res, next) => {
  // 按角色白名单做访问控制，不在白名单直接拦截
  if (!allowedRoles.includes(req.user?.role)) {
    return res.status(403).json({ message: '权限不足' });
  }
  return next();
};

module.exports = auth;
module.exports.checkPermission = checkPermission;
module.exports.checkRole = checkRole;
