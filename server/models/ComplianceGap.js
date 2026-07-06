const { query } = require('../config/database')

class ComplianceGap {
  static async getChecklist() {
    const sql = `
      SELECT id, category, item_name, description, requirement, check_method, weight, is_required, sort_order
      FROM compliance_checklist
      ORDER BY sort_order ASC, id ASC
    `
    return query(sql)
  }

  static async getChecklistByCategory() {
    const items = await this.getChecklist()
    const grouped = {}
    for (const item of items) {
      if (!grouped[item.category]) {
        grouped[item.category] = []
      }
      grouped[item.category].push(item)
    }
    return grouped
  }

  static async runScan(userId) {
    const checklist = await this.getChecklist()
    const scanId = `SCAN-${Date.now()}-${Math.random().toString(36).substr(2, 6).toUpperCase()}`

    const scanResults = []
    for (const item of checklist) {
      const result = await this.checkItem(item)
      scanResults.push({
        scan_id: scanId,
        checklist_id: item.id,
        status: result.status,
        finding: result.finding,
        evidence: result.evidence,
        risk_level: result.riskLevel,
        scanned_by: userId
      })
    }

    if (scanResults.length > 0) {
      const insertSql = `
        INSERT INTO compliance_scan_results (scan_id, checklist_id, status, finding, evidence, risk_level, scanned_by)
        VALUES ${scanResults.map(() => '(?, ?, ?, ?, ?, ?, ?)').join(', ')}
      `
      const values = []
      for (const r of scanResults) {
        values.push(r.scan_id, r.checklist_id, r.status, r.finding, r.evidence, r.risk_level, r.scanned_by)
      }
      await query(insertSql, values)
    }

    return { scanId, results: scanResults }
  }

  static async checkItem(item) {
    const checks = {
      '数据资产分类标识': async () => {
        const [result] = await query(
          `SELECT COUNT(*) as total, SUM(CASE WHEN sensitivity_level IS NULL OR sensitivity_level = '' THEN 1 ELSE 0 END) as unclassified FROM data_assets`
        )
        const total = result.total || 0
        const unclassified = result.unclassified || 0
        if (total === 0) return { status: 'not_applicable', finding: '暂无数据资产', evidence: '数据资产表为空', riskLevel: 'LOW' }
        if (unclassified === 0) return { status: 'pass', finding: null, evidence: `全部 ${total} 个资产已完成分类`, riskLevel: 'LOW' }
        return { status: 'fail', finding: `${unclassified}/${total} 个资产未分类`, evidence: `存在 ${unclassified} 个未分类资产`, riskLevel: 'HIGH' }
      },
      '敏感数据加密存储': async () => {
        const [result] = await query(
          `SELECT COUNT(*) as total, SUM(CASE WHEN (sensitivity_level IN ('L3','L4')) AND (asset_desc_cipher IS NULL OR asset_desc_cipher = '') THEN 1 ELSE 0 END) as unencrypted FROM data_assets`
        )
        const unencrypted = result.unencrypted || 0
        if (unencrypted === 0) return { status: 'pass', finding: null, evidence: 'L3/L4 级别资产均已加密', riskLevel: 'LOW' }
        return { status: 'fail', finding: `${unencrypted} 个高敏感资产未加密`, evidence: `发现 ${unencrypted} 个 L3/L4 资产未加密存储`, riskLevel: 'CRITICAL' }
      },
      '数据分级标识准确性': async () => {
        const [result] = await query(
          `SELECT COUNT(*) as total FROM data_assets WHERE sensitivity_level IS NOT NULL AND sensitivity_level != ''`
        )
        const total = result.total || 0
        if (total > 0) return { status: 'pass', finding: null, evidence: `${total} 个资产已分级标识`, riskLevel: 'LOW' }
        return { status: 'fail', finding: '无法验证分级准确性', evidence: '缺少已分级资产数据', riskLevel: 'MEDIUM' }
      },
      '基于角色的访问控制': async () => {
        const [result] = await query(`SELECT COUNT(DISTINCT role) as roleCount FROM users`)
        const roleCount = result.roleCount || 0
        if (roleCount >= 2) return { status: 'pass', finding: null, evidence: `已配置 ${roleCount} 种角色`, riskLevel: 'LOW' }
        return { status: 'fail', finding: '角色配置不足', evidence: `仅配置 ${roleCount} 种角色`, riskLevel: 'HIGH' }
      },
      '最小权限原则': async () => {
        const [result] = await query(
          `SELECT COUNT(*) as count FROM data_access_log dal JOIN users u ON dal.user_id = u.id WHERE u.role = 'staff' AND dal.data_level IN ('L3','L4')`
        )
        const count = result.count || 0
        if (count === 0) return { status: 'pass', finding: null, evidence: '未发现越权访问记录', riskLevel: 'LOW' }
        return { status: 'fail', finding: `${count} 次越权访问`, evidence: `普通员工访问高敏感数据 ${count} 次`, riskLevel: 'HIGH' }
      },
      '特权账号管理': async () => {
        const [result] = await query(`SELECT COUNT(*) as count FROM users WHERE role = 'admin'`)
        const count = result.count || 0
        if (count <= 3) return { status: 'pass', finding: null, evidence: `管理员账号 ${count} 个，数量合理`, riskLevel: 'LOW' }
        return { status: 'partial', finding: '管理员账号过多', evidence: `存在 ${count} 个管理员账号`, riskLevel: 'MEDIUM' }
      },
      '操作日志完整性': async () => {
        const [result] = await query(`SELECT COUNT(*) as count FROM audit_logs`)
        const count = result.count || 0
        if (count > 0) return { status: 'pass', finding: null, evidence: `审计日志 ${count} 条记录`, riskLevel: 'LOW' }
        return { status: 'fail', finding: '无审计日志记录', evidence: '审计日志表为空', riskLevel: 'HIGH' }
      },
      '日志防篡改': async () => {
        return { status: 'partial', finding: '需人工验证日志防篡改机制', evidence: '系统已记录审计日志，需确认存储安全', riskLevel: 'MEDIUM' }
      },
      '异常行为告警': async () => {
        const [result] = await query(`SELECT COUNT(*) as count FROM risk_alerts WHERE status = 'unhandled'`)
        const count = result.count || 0
        if (count === 0) return { status: 'pass', finding: null, evidence: '无未处理告警', riskLevel: 'LOW' }
        return { status: 'partial', finding: `${count} 个未处理告警`, evidence: `存在 ${count} 个待处理风险告警`, riskLevel: 'MEDIUM' }
      },
      '数据采集合规': async () => {
        return { status: 'partial', finding: '需人工审查数据采集流程', evidence: '系统无法自动验证采集流程合规性', riskLevel: 'MEDIUM' }
      },
      '数据存储期限': async () => {
        const [result] = await query(`SELECT COUNT(*) as count, MIN(created_at) as oldest FROM data_assets`)
        if (result.oldest) return { status: 'partial', finding: '需确认数据保留策略', evidence: `最早数据创建于 ${result.oldest}`, riskLevel: 'MEDIUM' }
        return { status: 'not_applicable', finding: '暂无数据资产', evidence: '数据资产表为空', riskLevel: 'LOW' }
      },
      '数据删除机制': async () => {
        return { status: 'partial', finding: '需人工验证数据删除流程', evidence: '系统无法自动验证删除机制', riskLevel: 'MEDIUM' }
      },
      '安全策略覆盖度': async () => {
        const [policies] = await query(`SELECT COUNT(*) as count FROM security_policies`)
        const [assets] = await query(`SELECT COUNT(*) as count FROM data_assets`)
        const policyCount = policies.count || 0
        const assetCount = assets.count || 0
        if (policyCount === 0 && assetCount === 0) return { status: 'not_applicable', finding: '暂无策略和资产', evidence: '策略表和资产表均为空', riskLevel: 'LOW' }
        if (policyCount > 0) return { status: 'pass', finding: null, evidence: `已配置 ${policyCount} 条安全策略`, riskLevel: 'LOW' }
        return { status: 'fail', finding: '未配置安全策略', evidence: `存在 ${assetCount} 个资产但无安全策略`, riskLevel: 'HIGH' }
      },
      '策略执行有效性': async () => {
        const [result] = await query(`SELECT COUNT(*) as count FROM security_policies`)
        const count = result.count || 0
        if (count > 0) return { status: 'pass', finding: null, evidence: `${count} 条策略已配置`, riskLevel: 'LOW' }
        return { status: 'partial', finding: '无安全策略', evidence: '需配置安全策略', riskLevel: 'MEDIUM' }
      },
      '应急预案': async () => {
        return { status: 'partial', finding: '需人工确认应急预案', evidence: '系统无法自动验证应急预案', riskLevel: 'MEDIUM' }
      }
    }

    const checkFn = checks[item.item_name]
    if (checkFn) {
      return checkFn()
    }

    return { status: 'not_applicable', finding: '暂不支持自动检查', evidence: '需人工评估', riskLevel: 'LOW' }
  }

  static async getScanResults(scanId) {
    const sql = `
      SELECT sr.id, sr.scan_id, sr.status, sr.finding, sr.evidence, sr.risk_level, sr.scanned_at,
             cl.category, cl.item_name, cl.description, cl.requirement, cl.weight
      FROM compliance_scan_results sr
      JOIN compliance_checklist cl ON sr.checklist_id = cl.id
      WHERE sr.scan_id = ?
      ORDER BY cl.sort_order ASC
    `
    return query(sql, [scanId])
  }

  static async updateScanResult(id, updates) {
    const fields = []
    const values = []
    for (const [key, value] of Object.entries(updates)) {
      const allowedFields = ['status', 'finding', 'evidence', 'risk_level']
      if (allowedFields.includes(key)) {
        fields.push(`${key} = ?`)
        values.push(value)
      }
    }
    if (fields.length === 0) return null
    values.push(id)
    const sql = `UPDATE compliance_scan_results SET ${fields.join(', ')} WHERE id = ?`
    await query(sql, values)
    const [result] = await query(
      `SELECT sr.*, cl.category, cl.item_name FROM compliance_scan_results sr
       JOIN compliance_checklist cl ON sr.checklist_id = cl.id
       WHERE sr.id = ?`, [id]
    )
    return result
  }

  static async getScanHistory(page = 1, limit = 10) {
    const offset = (page - 1) * limit
    const sql = `
      SELECT scan_id, COUNT(*) as total_items,
             SUM(CASE WHEN status = 'pass' THEN 1 ELSE 0 END) as pass_count,
             SUM(CASE WHEN status = 'fail' THEN 1 ELSE 0 END) as fail_count,
             SUM(CASE WHEN status = 'partial' THEN 1 ELSE 0 END) as partial_count,
             MAX(scanned_at) as scanned_at
      FROM compliance_scan_results
      GROUP BY scan_id
      ORDER BY MAX(scanned_at) DESC
      LIMIT ? OFFSET ?
    `
    const countSql = `
      SELECT COUNT(DISTINCT scan_id) as total FROM compliance_scan_results
    `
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

  static async generateReport(scanId, userId, reportName) {
    const results = await this.getScanResults(scanId)
    if (results.length === 0) {
      throw new Error('扫描结果不存在')
    }

    const totalItems = results.length
    const passCount = results.filter(r => r.status === 'pass').length
    const failCount = results.filter(r => r.status === 'fail').length
    const partialCount = results.filter(r => r.status === 'partial').length
    const complianceRate = totalItems > 0 ? Math.round((passCount / totalItems) * 10000) / 100 : 0

    const nonConformities = results
      .filter(r => r.status === 'fail' || r.status === 'partial')
      .map(r => ({
        category: r.category,
        item: r.item_name,
        description: r.description,
        requirement: r.requirement,
        status: r.status === 'fail' ? '不符合' : '部分符合',
        finding: r.finding,
        evidence: r.evidence,
        riskLevel: r.risk_level
      }))

    const remediationSuggestions = nonConformities.map(item => ({
      item: item.item,
      category: item.category,
      suggestion: generateSuggestion(item),
      priority: item.riskLevel === 'CRITICAL' ? '紧急' : item.riskLevel === 'HIGH' ? '高' : '中',
      riskLevel: item.riskLevel
    }))

    const summary = generateSummary(totalItems, passCount, failCount, partialCount, complianceRate, nonConformities)

    const insertSql = `
      INSERT INTO compliance_gap_reports (report_name, scan_id, total_items, pass_count, fail_count, partial_count, compliance_rate, summary, non_conformities, remediation_suggestions, generated_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `
    const result = await query(insertSql, [
      reportName || `合规差距报告-${new Date().toLocaleDateString('zh-CN')}`,
      scanId,
      totalItems,
      passCount,
      failCount,
      partialCount,
      complianceRate,
      summary,
      JSON.stringify(nonConformities),
      JSON.stringify(remediationSuggestions),
      userId
    ])

    return {
      id: result.insertId,
      reportName,
      scanId,
      totalItems,
      passCount,
      failCount,
      partialCount,
      complianceRate,
      summary,
      nonConformities,
      remediationSuggestions
    }
  }

  static async getReports(page = 1, limit = 10) {
    const offset = (page - 1) * limit
    const sql = `
      SELECT id, report_name, scan_id, total_items, pass_count, fail_count, partial_count, compliance_rate, summary, generated_at
      FROM compliance_gap_reports
      ORDER BY generated_at DESC
      LIMIT ? OFFSET ?
    `
    const countSql = `SELECT COUNT(*) as total FROM compliance_gap_reports`
    const [results, countResult] = await Promise.all([
      query(sql, [limit, offset]),
      query(countSql)
    ])
    return {
      reports: results,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total: countResult[0].total,
        pages: Math.ceil(countResult[0].total / limit)
      }
    }
  }

  static async getReportById(id) {
    const sql = `SELECT * FROM compliance_gap_reports WHERE id = ?`
    const reports = await query(sql, [id])
    if (reports.length === 0) return null
    const report = reports[0]
    if (typeof report.non_conformities === 'string') {
      report.non_conformities = JSON.parse(report.non_conformities)
    }
    if (typeof report.remediation_suggestions === 'string') {
      report.remediation_suggestions = JSON.parse(report.remediation_suggestions)
    }
    return report
  }
}

function generateSuggestion(item) {
  const suggestions = {
    '数据资产分类标识': '建议立即对所有数据资产进行分级标识，按照L1-L4标准完成分类，并在系统中更新sensitivity_level字段',
    '敏感数据加密存储': '建议对L3/L4级别敏感数据启用加密存储，使用AES-256等强加密算法，并妥善管理加密密钥',
    '数据分级标识准确性': '建议定期审查数据分级标识的准确性，建立分级变更审批流程',
    '基于角色的访问控制': '建议完善角色定义，确保每个角色具有明确且最小化的权限范围',
    '最小权限原则': '建议审查用户权限配置，撤销不必要的访问权限，实施定期权限审计',
    '特权账号管理': '建议减少管理员账号数量，为管理员启用多因素认证，并记录所有管理员操作',
    '操作日志完整性': '建议确保所有数据操作都有完整的审计日志，日志保留期限不少于6个月',
    '日志防篡改': '建议将审计日志存储到独立的、不可篡改的存储系统中，并设置严格的访问控制',
    '异常行为告警': '建议配置异常访问行为自动告警规则，及时处理风险告警',
    '数据采集合规': '建议审查数据采集流程，确保获得用户明确同意，并告知数据用途',
    '数据存储期限': '建议制定数据保留策略，明确各类数据的存储期限，定期清理过期数据',
    '数据删除机制': '建议建立安全的数据删除/销毁流程，确保数据不可恢复，并保留删除记录',
    '安全策略覆盖度': '建议为所有数据资产配置安全策略，确保策略覆盖率达到100%',
    '策略执行有效性': '建议定期评估安全策略执行效果，对失效策略及时调整',
    '应急预案': '建议制定数据安全事件应急预案，并定期组织演练'
  }
  return suggestions[item.item] || `建议针对"${item.item}"制定专项整改计划，明确责任人和完成时限`
}

function generateSummary(totalItems, passCount, failCount, partialCount, complianceRate, nonConformities) {
  const criticalCount = nonConformities.filter(n => n.riskLevel === 'CRITICAL').length
  const highCount = nonConformities.filter(n => n.riskLevel === 'HIGH').length

  let level = '良好'
  if (complianceRate < 60) level = '严重不足'
  else if (complianceRate < 80) level = '有待改进'
  else if (complianceRate < 90) level = '基本达标'

  return `合规差距分析报告：共检查 ${totalItems} 项，通过 ${passCount} 项，不符合 ${failCount} 项，部分符合 ${partialCount} 项，合规率 ${complianceRate}%。`
    + `发现严重风险 ${criticalCount} 项，高风险 ${highCount} 项。整体合规水平：${level}。`
    + `建议优先处理严重和高风险项，制定整改计划并限期完成。`
}

module.exports = ComplianceGap