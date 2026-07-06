const { query } = require('../config/database')

class SensitiveData {
  static async getRules(category) {
    let sql = 'SELECT * FROM sensitive_data_rules WHERE is_active = 1'
    const params = []
    if (category) {
      sql += ' AND category = ?'
      params.push(category)
    }
    sql += ' ORDER BY rule_type DESC, id ASC'
    return query(sql, params)
  }

  static async getAllRules() {
    return query('SELECT * FROM sensitive_data_rules ORDER BY rule_type DESC, id ASC')
  }

  static async addCustomRule({ ruleName, category, pattern, description, example }) {
    const sql = `
      INSERT INTO sensitive_data_rules (rule_name, rule_type, category, pattern, description, example, is_active)
      VALUES (?, 'custom', ?, ?, ?, ?, 1)
    `
    const result = await query(sql, [ruleName, category, pattern, description || '', example || ''])
    return { id: result.insertId, ruleName, category, pattern }
  }

  static async updateRule(id, updates) {
    const allowedFields = ['rule_name', 'category', 'pattern', 'description', 'example', 'is_active']
    const sets = []
    const values = []
    for (const [key, value] of Object.entries(updates)) {
      if (allowedFields.includes(key)) {
        sets.push(`${key} = ?`)
        values.push(value)
      }
    }
    if (sets.length === 0) return false
    values.push(id)
    const sql = `UPDATE sensitive_data_rules SET ${sets.join(', ')} WHERE id = ? AND rule_type = 'custom'`
    const result = await query(sql, values)
    return result.affectedRows > 0
  }

  static async deleteRule(id) {
    const sql = `DELETE FROM sensitive_data_rules WHERE id = ? AND rule_type = 'custom'`
    const result = await query(sql, [id])
    return result.affectedRows > 0
  }

  static async toggleRule(id, isActive) {
    const sql = `UPDATE sensitive_data_rules SET is_active = ? WHERE id = ?`
    const result = await query(sql, [isActive ? 1 : 0, id])
    return result.affectedRows > 0
  }

  static async runScan(userId, ruleIds) {
    const rules = ruleIds && ruleIds.length > 0
      ? await query('SELECT * FROM sensitive_data_rules WHERE is_active = 1 AND id IN (?)', [ruleIds])
      : await query('SELECT * FROM sensitive_data_rules WHERE is_active = 1')

    if (rules.length === 0) {
      throw new Error('没有可用的扫描规则')
    }

    const assets = await query(`
      SELECT id, asset_name, asset_desc_cipher, sensitivity_level
      FROM data_assets
    `)

    const scanId = `SEN-${Date.now()}-${Math.random().toString(36).substr(2, 6).toUpperCase()}`
    const scanResults = []

    for (const rule of rules) {
      let regex
      try {
        regex = new RegExp(rule.pattern, 'g')
      } catch (e) {
        continue
      }

      for (const asset of assets) {
        const textToScan = [
          asset.asset_name || '',
          asset.asset_desc_cipher || ''
        ].join(' ')

        const matches = textToScan.match(regex)
        if (matches && matches.length > 0) {
          const masked = matches.map(m => maskContent(m, rule.rule_name)).slice(0, 5)
          scanResults.push({
            scan_id: scanId,
            rule_id: rule.id,
            asset_id: asset.id,
            matched_content: masked.join('; '),
            match_count: matches.length,
            created_by: userId
          })
        }
      }
    }

    if (scanResults.length > 0) {
      const insertSql = `
        INSERT INTO sensitive_data_scan_results (scan_id, rule_id, asset_id, matched_content, match_count, created_by)
        VALUES ${scanResults.map(() => '(?, ?, ?, ?, ?, ?)').join(', ')}
      `
      const values = []
      for (const r of scanResults) {
        values.push(r.scan_id, r.rule_id, r.asset_id, r.matched_content, r.match_count, r.created_by)
      }
      await query(insertSql, values)
    }

    const stats = await this.getScanStats(scanId)
    return { scanId, stats, resultCount: scanResults.length }
  }

  static async getScanStats(scanId) {
    const sql = `
      SELECT
        COUNT(*) as total_hits,
        COUNT(DISTINCT asset_id) as affected_assets,
        COUNT(DISTINCT rule_id) as triggered_rules,
        SUM(match_count) as total_matches
      FROM sensitive_data_scan_results
      WHERE scan_id = ?
    `
    const [result] = await query(sql, [scanId])
    return result
  }

  static async getScanResults(scanId) {
    const sql = `
      SELECT sr.id, sr.scan_id, sr.matched_content, sr.match_count, sr.scanned_at,
             sdr.rule_name, sdr.category, sdr.pattern,
             da.asset_name, da.sensitivity_level
      FROM sensitive_data_scan_results sr
      JOIN sensitive_data_rules sdr ON sr.rule_id = sdr.id
      LEFT JOIN data_assets da ON sr.asset_id = da.id
      WHERE sr.scan_id = ?
      ORDER BY sr.match_count DESC
    `
    return query(sql, [scanId])
  }

  static async getScanHistory(page = 1, limit = 10) {
    const offset = (page - 1) * limit
    const sql = `
      SELECT scan_id,
             COUNT(*) as total_hits,
             COUNT(DISTINCT asset_id) as affected_assets,
             COUNT(DISTINCT rule_id) as triggered_rules,
             SUM(match_count) as total_matches,
             MAX(scanned_at) as scanned_at
      FROM sensitive_data_scan_results
      GROUP BY scan_id
      ORDER BY MAX(scanned_at) DESC
      LIMIT ? OFFSET ?
    `
    const countSql = `SELECT COUNT(DISTINCT scan_id) as total FROM sensitive_data_scan_results`
    const [results, countResult] = await Promise.all([
      query(sql, [limit, offset]),
      query(countSql)
    ])
    return {
      scans: results,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total: countResult[0].total,
        pages: Math.ceil(countResult[0].total / limit)
      }
    }
  }

  static async getStatistics() {
    const categoryStats = await query(`
      SELECT sdr.category, COUNT(DISTINCT sr.scan_id) as scan_count,
             SUM(sr.match_count) as total_matches,
             COUNT(DISTINCT sr.asset_id) as affected_assets
      FROM sensitive_data_scan_results sr
      JOIN sensitive_data_rules sdr ON sr.rule_id = sdr.id
      GROUP BY sdr.category
    `)

    const ruleStats = await query(`
      SELECT sdr.rule_name, sdr.category, COUNT(*) as hit_count,
             SUM(sr.match_count) as total_matches
      FROM sensitive_data_scan_results sr
      JOIN sensitive_data_rules sdr ON sr.rule_id = sdr.id
      GROUP BY sr.rule_id, sdr.rule_name, sdr.category
      ORDER BY total_matches DESC
    `)

    const assetStats = await query(`
      SELECT da.asset_name, da.sensitivity_level,
             COUNT(DISTINCT sr.scan_id) as scan_count,
             SUM(sr.match_count) as total_matches,
             COUNT(DISTINCT sr.rule_id) as triggered_rules
      FROM sensitive_data_scan_results sr
      JOIN data_assets da ON sr.asset_id = da.id
      GROUP BY sr.asset_id, da.asset_name, da.sensitivity_level
      ORDER BY total_matches DESC
    `)

    const [totalResult] = await query(`
      SELECT COUNT(*) as total_hits, SUM(match_count) as total_matches,
             COUNT(DISTINCT asset_id) as affected_assets,
             COUNT(DISTINCT rule_id) as triggered_rules
      FROM sensitive_data_scan_results
    `)

    return {
      overview: totalResult,
      byCategory: categoryStats,
      byRule: ruleStats,
      byAsset: assetStats
    }
  }
}

function maskContent(content, ruleName) {
  if (!content) return '***'
  if (content.length <= 4) return content[0] + '***'
  const len = content.length
  const showLen = Math.min(4, Math.floor(len / 4))
  return content.substring(0, showLen) + '***' + content.substring(len - showLen)
}

module.exports = SensitiveData