const { query } = require('../config/database')

class AssetApproval {
  static async createApproval({ assetId, requestedBy, requestType, originalData, proposedData }) {
    const sql = `
      INSERT INTO asset_approvals (asset_id, requested_by, request_type, original_data, proposed_data, status)
      VALUES (?, ?, ?, ?, ?, 'pending')
    `
    const result = await query(sql, [
      assetId,
      requestedBy,
      requestType,
      originalData ? JSON.stringify(originalData) : null,
      JSON.stringify(proposedData)
    ])
    return result.insertId
  }

  static async getApprovals({ status, page = 1, limit = 20 }) {
    const offset = (page - 1) * limit
    let whereClause = 'WHERE 1=1'
    const params = []

    if (status) {
      whereClause += ' AND a.status = ?'
      params.push(status)
    }

    const sql = `
      SELECT a.*,
             u1.username as requester_name,
             u2.username as reviewer_name,
             da.asset_name
      FROM asset_approvals a
      LEFT JOIN users u1 ON a.requested_by = u1.id
      LEFT JOIN users u2 ON a.reviewed_by = u2.id
      LEFT JOIN data_assets da ON a.asset_id = da.id
      ${whereClause}
      ORDER BY a.created_at DESC
      LIMIT ? OFFSET ?
    `

    const countSql = `SELECT COUNT(*) as total FROM asset_approvals a ${whereClause}`

    const [approvals, countResult] = await Promise.all([
      query(sql, [...params, limit, offset]),
      query(countSql, params)
    ])

    return {
      approvals: approvals.map(a => ({
        ...a,
        original_data: typeof a.original_data === 'string' ? JSON.parse(a.original_data) : a.original_data,
        proposed_data: typeof a.proposed_data === 'string' ? JSON.parse(a.proposed_data) : a.proposed_data
      })),
      pagination: {
        page,
        limit,
        total: countResult[0].total,
        pages: Math.ceil(countResult[0].total / limit)
      }
    }
  }

  static async getPendingCount() {
    const [result] = await query(
      `SELECT COUNT(*) as count FROM asset_approvals WHERE status = 'pending'`
    )
    return result.count
  }

  static async approve(approvalId, reviewerId, comment) {
    const [approval] = await query(
      `SELECT * FROM asset_approvals WHERE id = ? AND status = 'pending'`,
      [approvalId]
    )
    if (!approval) {
      throw new Error('审批记录不存在或已处理')
    }

    const proposedData = typeof approval.proposed_data === 'string'
      ? JSON.parse(approval.proposed_data)
      : approval.proposed_data

    if (approval.request_type === 'edit') {
      await query(
        `UPDATE data_assets
         SET asset_name = ?, asset_type = ?, sensitivity_level = ?,
             asset_desc_cipher = ?, is_sensitive = ?, updated_at = NOW()
         WHERE id = ?`,
        [
          proposedData.asset_name,
          proposedData.asset_type,
          proposedData.sensitivity_level,
          proposedData.asset_description || '',
          proposedData.is_sensitive ? 1 : 0,
          approval.asset_id
        ]
      )
    }

    await query(
      `UPDATE asset_approvals SET status = 'approved', reviewed_by = ?, review_comment = ?, updated_at = NOW() WHERE id = ?`,
      [reviewerId, comment || null, approvalId]
    )

    return { message: '审批已通过，资产已更新' }
  }

  static async reject(approvalId, reviewerId, comment) {
    const [approval] = await query(
      `SELECT * FROM asset_approvals WHERE id = ? AND status = 'pending'`,
      [approvalId]
    )
    if (!approval) {
      throw new Error('审批记录不存在或已处理')
    }

    await query(
      `UPDATE asset_approvals SET status = 'rejected', reviewed_by = ?, review_comment = ?, updated_at = NOW() WHERE id = ?`,
      [reviewerId, comment || null, approvalId]
    )

    return { message: '审批已拒绝' }
  }
}

module.exports = AssetApproval