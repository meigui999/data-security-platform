const mysql = require('mysql2/promise')
require('dotenv').config()

const dbConfig = {
  host: process.env.DB_HOST || 'localhost',
  port: process.env.DB_PORT || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'db_security',
  charset: 'utf8mb4',
  timezone: '+08:00'
}

const createComplianceChecklistSQL = `
CREATE TABLE IF NOT EXISTS compliance_checklist (
  id BIGINT AUTO_INCREMENT PRIMARY KEY COMMENT '检查项ID',
  category VARCHAR(100) NOT NULL COMMENT '检查类别',
  item_name VARCHAR(200) NOT NULL COMMENT '检查项名称',
  description TEXT COMMENT '检查项描述',
  requirement TEXT COMMENT '合规要求',
  check_method VARCHAR(100) COMMENT '检查方法',
  weight INT DEFAULT 1 COMMENT '权重',
  is_required TINYINT DEFAULT 1 COMMENT '是否必须：0-可选，1-必须',
  sort_order INT DEFAULT 0 COMMENT '排序',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_category (category)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='合规自查清单模板'
`

const createComplianceScanResultsSQL = `
CREATE TABLE IF NOT EXISTS compliance_scan_results (
  id BIGINT AUTO_INCREMENT PRIMARY KEY COMMENT '扫描结果ID',
  scan_id VARCHAR(50) NOT NULL COMMENT '扫描批次ID',
  checklist_id BIGINT NOT NULL COMMENT '检查项ID',
  status ENUM('pass', 'fail', 'partial', 'not_applicable') NOT NULL DEFAULT 'fail' COMMENT '检查结果',
  finding TEXT COMMENT '发现的问题',
  evidence TEXT COMMENT '证据/说明',
  risk_level ENUM('LOW', 'MEDIUM', 'HIGH', 'CRITICAL') DEFAULT 'MEDIUM' COMMENT '风险等级',
  scanned_by BIGINT UNSIGNED COMMENT '扫描人ID',
  scanned_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP COMMENT '扫描时间',
  INDEX idx_scan_id (scan_id),
  INDEX idx_checklist_id (checklist_id),
  INDEX idx_status (status),
  FOREIGN KEY (checklist_id) REFERENCES compliance_checklist(id) ON DELETE CASCADE,
  FOREIGN KEY (scanned_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='合规扫描结果'
`

const createComplianceGapReportsSQL = `
CREATE TABLE IF NOT EXISTS compliance_gap_reports (
  id BIGINT AUTO_INCREMENT PRIMARY KEY COMMENT '报告ID',
  report_name VARCHAR(200) NOT NULL COMMENT '报告名称',
  scan_id VARCHAR(50) NOT NULL COMMENT '关联扫描批次ID',
  total_items INT DEFAULT 0 COMMENT '检查项总数',
  pass_count INT DEFAULT 0 COMMENT '通过数',
  fail_count INT DEFAULT 0 COMMENT '不通过数',
  partial_count INT DEFAULT 0 COMMENT '部分通过数',
  compliance_rate DECIMAL(5,2) DEFAULT 0 COMMENT '合规率(%)',
  summary TEXT COMMENT '报告摘要',
  non_conformities JSON COMMENT '不符合项列表',
  remediation_suggestions JSON COMMENT '整改建议列表',
  generated_by BIGINT UNSIGNED COMMENT '生成人ID',
  generated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP COMMENT '生成时间',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_scan_id (scan_id),
  INDEX idx_generated_at (generated_at),
  FOREIGN KEY (generated_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='合规差距报告'
`

async function migrate() {
  const connection = await mysql.createConnection(dbConfig)
  console.log('数据库连接成功')

  try {
    await connection.query(createComplianceChecklistSQL)
    console.log('✅ compliance_checklist 表创建成功')

    await connection.query(createComplianceScanResultsSQL)
    console.log('✅ compliance_scan_results 表创建成功')

    await connection.query(createComplianceGapReportsSQL)
    console.log('✅ compliance_gap_reports 表创建成功')

    const [existing] = await connection.query('SELECT COUNT(*) as count FROM compliance_checklist')
    if (existing[0].count === 0) {
      await seedChecklist(connection)
      console.log('✅ 合规自查清单种子数据插入成功')
    } else {
      console.log('ℹ️  合规自查清单已有数据，跳过种子数据')
    }
  } catch (error) {
    console.error('迁移失败:', error.message)
    throw error
  } finally {
    await connection.end()
  }
}

async function seedChecklist(connection) {
  const items = [
    { category: '数据分类分级', item_name: '数据资产分类标识', description: '所有数据资产是否已按L1-L4级别进行分类标识', requirement: '《数据安全法》第21条：国家建立数据分类分级保护制度', check_method: '检查数据资产表中sensitivity_level字段是否为空', weight: 3, is_required: 1, sort_order: 1 },
    { category: '数据分类分级', item_name: '敏感数据加密存储', description: 'L3/L4级别敏感数据是否已加密存储', requirement: '《个人信息保护法》第51条：采取加密等安全技术措施', check_method: '检查L3/L4级别资产是否启用加密', weight: 3, is_required: 1, sort_order: 2 },
    { category: '数据分类分级', item_name: '数据分级标识准确性', description: '数据分级标识是否与实际数据敏感度匹配', requirement: '《数据安全法》第21条', check_method: '抽查数据资产分级是否合理', weight: 2, is_required: 1, sort_order: 3 },
    { category: '访问控制', item_name: '基于角色的访问控制', description: '是否实施了基于角色的访问控制(RBAC)', requirement: '《网络安全法》第21条：采取访问控制措施', check_method: '检查用户角色与权限配置', weight: 3, is_required: 1, sort_order: 4 },
    { category: '访问控制', item_name: '最小权限原则', description: '用户权限是否遵循最小权限原则', requirement: '《个人信息保护法》第6条：收集限于实现处理目的的最小范围', check_method: '检查是否存在越权访问记录', weight: 2, is_required: 1, sort_order: 5 },
    { category: '访问控制', item_name: '特权账号管理', description: '管理员账号是否有多因素认证和操作审计', requirement: '《网络安全等级保护基本要求》8.1.4.2', check_method: '检查管理员账号安全配置', weight: 2, is_required: 1, sort_order: 6 },
    { category: '审计日志', item_name: '操作日志完整性', description: '所有数据操作是否都有完整的审计日志记录', requirement: '《网络安全法》第21条：留存相关的网络日志不少于六个月', check_method: '检查审计日志表记录是否完整', weight: 3, is_required: 1, sort_order: 7 },
    { category: '审计日志', item_name: '日志防篡改', description: '审计日志是否有防篡改保护措施', requirement: '《网络安全等级保护基本要求》8.1.4.3', check_method: '检查日志存储和访问控制', weight: 2, is_required: 1, sort_order: 8 },
    { category: '审计日志', item_name: '异常行为告警', description: '是否配置了异常访问行为自动告警', requirement: '《数据安全法》第29条：加强风险监测', check_method: '检查风险告警配置和记录', weight: 2, is_required: 1, sort_order: 9 },
    { category: '数据生命周期', item_name: '数据采集合规', description: '数据采集是否获得用户同意并明确告知用途', requirement: '《个人信息保护法》第13条：取得个人的同意', check_method: '检查数据采集流程和同意记录', weight: 2, is_required: 1, sort_order: 10 },
    { category: '数据生命周期', item_name: '数据存储期限', description: '是否设定了数据存储期限并定期清理过期数据', requirement: '《个人信息保护法》第19条：保存期限为实现目的所必要的最短时间', check_method: '检查数据保留策略', weight: 2, is_required: 1, sort_order: 11 },
    { category: '数据生命周期', item_name: '数据删除机制', description: '是否具备安全的数据删除/销毁机制', requirement: '《个人信息保护法》第47条：主动删除个人信息', check_method: '检查数据删除流程和记录', weight: 2, is_required: 1, sort_order: 12 },
    { category: '安全策略', item_name: '安全策略覆盖度', description: '安全策略是否覆盖所有数据资产和用户', requirement: '《数据安全法》第27条：建立健全全流程数据安全管理制度', check_method: '检查安全策略表覆盖范围', weight: 2, is_required: 1, sort_order: 13 },
    { category: '安全策略', item_name: '策略执行有效性', description: '安全策略是否有效执行并定期评估', requirement: '《网络安全法》第34条：定期进行安全评估', check_method: '检查策略执行记录和评估报告', weight: 2, is_required: 1, sort_order: 14 },
    { category: '安全策略', item_name: '应急预案', description: '是否制定了数据安全事件应急预案', requirement: '《数据安全法》第29条：建立数据安全应急处置机制', check_method: '检查应急预案文档和演练记录', weight: 2, is_required: 1, sort_order: 15 }
  ]

  const sql = `
    INSERT INTO compliance_checklist (category, item_name, description, requirement, check_method, weight, is_required, sort_order)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `

  for (const item of items) {
    await connection.query(sql, [
      item.category, item.item_name, item.description,
      item.requirement, item.check_method, item.weight,
      item.is_required, item.sort_order
    ])
  }
}

migrate()
  .then(() => {
    console.log('迁移完成')
    process.exit(0)
  })
  .catch((error) => {
    console.error('迁移失败:', error)
    process.exit(1)
  })