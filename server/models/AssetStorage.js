const { query } = require('../config/database');
const fs = require('fs');
const path = require('path');

const UPLOAD_DIR = path.join(__dirname, '..', 'uploads');

if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

class AssetStorage {
  static async uploadFile({ assetId, fileName, fileType, filePath, fileSize, originalName, mimeType, createdBy }) {
    const result = await query(
      `INSERT INTO asset_files (asset_id, file_name, file_type, file_path, file_size, original_name, mime_type, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [assetId || null, fileName, fileType, filePath, fileSize, originalName, mimeType, createdBy]
    );

    const fileId = result.insertId;

    await query(
      `INSERT INTO asset_file_permissions (file_id, role, can_view, can_download) VALUES
       (?, 'admin', 1, 1),
       (?, 'auditor', 1, 0),
       (?, 'staff', 1, 0)`,
      [fileId, fileId, fileId]
    );

    return fileId;
  }

  static async addDatabaseTable({ assetId, tableName, tableConfig, createdBy }) {
    const result = await query(
      `INSERT INTO asset_files (asset_id, file_name, file_type, table_config, created_by)
       VALUES (?, ?, 'database_table', ?, ?)`,
      [assetId || null, tableName, JSON.stringify(tableConfig), createdBy]
    );

    const fileId = result.insertId;

    await query(
      `INSERT INTO asset_file_permissions (file_id, role, can_view, can_download) VALUES
       (?, 'admin', 1, 1),
       (?, 'auditor', 1, 0),
       (?, 'staff', 1, 0)`,
      [fileId, fileId, fileId]
    );

    return fileId;
  }

  static async getFiles({ fileType, page = 1, limit = 20, userRole, userId }) {
    const offset = (page - 1) * limit;
    const params = [];
    let whereClause = 'WHERE 1=1';

    if (fileType) {
      whereClause += ' AND f.file_type = ?';
      params.push(fileType);
    }

    whereClause += ` AND EXISTS (
      SELECT 1 FROM asset_file_permissions p
      WHERE p.file_id = f.id AND p.role = ? AND p.can_view = 1
    )`;
    params.push(userRole);

    const countResult = await query(
      `SELECT COUNT(*) as total FROM asset_files f ${whereClause}`,
      params
    );

    const files = await query(
      `SELECT f.*, u.username as creator_name
       FROM asset_files f
       LEFT JOIN users u ON f.created_by = u.id
       ${whereClause}
       ORDER BY f.created_at DESC
       LIMIT ? OFFSET ?`,
      [...params, parseInt(limit), offset]
    );

    return {
      files,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total: countResult[0].total,
        pages: Math.ceil(countResult[0].total / limit)
      }
    };
  }

  static async getFilesByAssetId(assetId, userRole) {
    return await query(
      `SELECT f.*, u.username as creator_name
       FROM asset_files f
       LEFT JOIN users u ON f.created_by = u.id
       WHERE f.asset_id = ?
       AND EXISTS (
         SELECT 1 FROM asset_file_permissions p
         WHERE p.file_id = f.id AND p.role = ? AND p.can_view = 1
       )
       ORDER BY f.created_at DESC`,
      [assetId, userRole]
    );
  }

  static async getFileById(fileId, userRole) {
    const files = await query(
      `SELECT f.*, u.username as creator_name
       FROM asset_files f
       LEFT JOIN users u ON f.created_by = u.id
       WHERE f.id = ?`,
      [fileId]
    );

    if (files.length === 0) return null;

    const permissions = await query(
      `SELECT * FROM asset_file_permissions WHERE file_id = ? AND role = ?`,
      [fileId, userRole]
    );

    if (permissions.length === 0 || !permissions[0].can_view) {
      return { ...files[0], accessDenied: true };
    }

    return {
      ...files[0],
      canDownload: !!permissions[0].can_download
    };
  }

  static async updateFile(fileId, { fileName, assetId }) {
    const updates = [];
    const params = [];

    if (fileName !== undefined) {
      updates.push('file_name = ?');
      params.push(fileName);
    }
    if (assetId !== undefined) {
      updates.push('asset_id = ?');
      params.push(assetId);
    }

    if (updates.length === 0) return false;

    updates.push('updated_at = NOW()');
    params.push(fileId);

    await query(
      `UPDATE asset_files SET ${updates.join(', ')} WHERE id = ?`,
      params
    );
    return true;
  }

  static async deleteFile(fileId) {
    const files = await query('SELECT * FROM asset_files WHERE id = ?', [fileId]);
    if (files.length === 0) return false;

    const file = files[0];
    if (file.file_path && fs.existsSync(file.file_path)) {
      fs.unlinkSync(file.file_path);
    }

    await query('DELETE FROM asset_file_permissions WHERE file_id = ?', [fileId]);
    await query('DELETE FROM asset_files WHERE id = ?', [fileId]);
    return true;
  }

  static async updatePermissions(fileId, permissions) {
    await query('DELETE FROM asset_file_permissions WHERE file_id = ?', [fileId]);

    for (const perm of permissions) {
      await query(
        `INSERT INTO asset_file_permissions (file_id, role, can_view, can_download)
         VALUES (?, ?, ?, ?)`,
        [fileId, perm.role, perm.canView ? 1 : 0, perm.canDownload ? 1 : 0]
      );
    }
    return true;
  }

  static async getPermissions(fileId) {
    return await query(
      'SELECT * FROM asset_file_permissions WHERE file_id = ?',
      [fileId]
    );
  }

  static async getStatistics() {
    const [typeStats, totalSize] = await Promise.all([
      query(
        `SELECT file_type, COUNT(*) as count
         FROM asset_files
         GROUP BY file_type`
      ),
      query(
        `SELECT COALESCE(SUM(file_size), 0) as total_size FROM asset_files`
      )
    ]);

    const totalCount = typeStats.reduce((sum, s) => sum + s.count, 0);

    return {
      totalCount,
      totalSize: totalSize[0].total_size,
      byType: typeStats
    };
  }
}

module.exports = AssetStorage;