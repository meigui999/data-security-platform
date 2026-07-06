const { pool } = require('../config/db');

/**
 * 记录登录日志
 */
const logLogin = async (user_id, ip, status, fail_reason = null) => {
  try {
    await pool.query(
      `INSERT INTO login_log (user_id, ip, status, fail_reason) VALUES (?, ?, ?, ?)`,
      [user_id || null, ip || '', status, fail_reason]
    );
  } catch (error) {
    console.error('Failed to write login log:', error.message);
  }
};

/**
 * 记录操作日志 (用于增删改操作)
 */
const logOperation = async (user_id, operation_type, operation_object, result = 'success') => {
  try {
    await pool.query(
      `INSERT INTO operation_log (user_id, operation_type, operation_object, result) VALUES (?, ?, ?, ?)`,
      [user_id || null, operation_type, operation_object, result]
    );
  } catch (error) {
    console.error('Failed to write operation log:', error.message);
  }
};

/**
 * 记录数据访问日志 (用于查询、导出敏感数据)
 */
const logDataAccess = async (user_id, data_name, data_level, access_type = 'read') => {
  try {
    await pool.query(
      `INSERT INTO data_access_log (user_id, data_name, data_level, access_type) VALUES (?, ?, ?, ?)`,
      [user_id || null, data_name, data_level, access_type]
    );
  } catch (error) {
    console.error('Failed to write data access log:', error.message);
  }
};

/**
 * 记录权限变更日志
 */
const logPermissionChange = async (target_user, operator, old_role, new_role) => {
  try {
    await pool.query(
      `INSERT INTO permission_log (target_user, operator, old_role, new_role) VALUES (?, ?, ?, ?)`,
      [target_user, operator, old_role, new_role]
    );
  } catch (error) {
    console.error('Failed to write permission log:', error.message);
  }
};

module.exports = {
  logLogin,
  logOperation,
  logDataAccess,
  logPermissionChange
};
