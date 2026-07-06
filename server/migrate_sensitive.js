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

const createRulesTableSQL = `
CREATE TABLE IF NOT EXISTS sensitive_data_rules (
  id BIGINT AUTO_INCREMENT PRIMARY KEY COMMENT '规则ID',
  rule_name VARCHAR(100) NOT NULL COMMENT '规则名称',
  rule_type ENUM('builtin', 'custom') NOT NULL DEFAULT 'builtin' COMMENT '规则类型：内置/自定义',
  category VARCHAR(50) NOT NULL COMMENT '分类：个人信息/企业商业秘密',
  pattern VARCHAR(500) NOT NULL COMMENT '正则表达式',
  description VARCHAR(300) COMMENT '规则描述',
  example VARCHAR(200) COMMENT '示例',
  is_active TINYINT DEFAULT 1 COMMENT '是否启用',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_category (category),
  INDEX idx_rule_type (rule_type),
  INDEX idx_is_active (is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='敏感数据规则库'
`

const createScanResultsTableSQL = `
CREATE TABLE IF NOT EXISTS sensitive_data_scan_results (
  id BIGINT AUTO_INCREMENT PRIMARY KEY COMMENT '结果ID',
  scan_id VARCHAR(50) NOT NULL COMMENT '扫描批次ID',
  rule_id BIGINT NOT NULL COMMENT '规则ID',
  asset_id BIGINT UNSIGNED COMMENT '关联资产ID',
  matched_content VARCHAR(500) COMMENT '匹配内容（脱敏）',
  match_count INT DEFAULT 0 COMMENT '匹配次数',
  scanned_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP COMMENT '扫描时间',
  created_by BIGINT UNSIGNED COMMENT '操作人ID',
  INDEX idx_scan_id (scan_id),
  INDEX idx_rule_id (rule_id),
  INDEX idx_asset_id (asset_id),
  FOREIGN KEY (rule_id) REFERENCES sensitive_data_rules(id) ON DELETE CASCADE,
  FOREIGN KEY (asset_id) REFERENCES data_assets(id) ON DELETE SET NULL,
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='敏感数据扫描结果'
`

const builtinRules = [
  {
    rule_name: '身份证号码',
    rule_type: 'builtin',
    category: '个人信息',
    pattern: '(?<![0-9])([1-9]\\d{5}(18|19|20)\\d{2}(0[1-9]|1[0-2])(0[1-9]|[12]\\d|3[01])\\d{3}[0-9Xx])(?![0-9])',
    description: '18位身份证号码，符合GB 11643-1999标准',
    example: '110101199001011234'
  },
  {
    rule_name: '手机号码',
    rule_type: 'builtin',
    category: '个人信息',
    pattern: '(?<![0-9])1[3-9]\\d{9}(?![0-9])',
    description: '中国大陆手机号码，11位数字',
    example: '13800138000'
  },
  {
    rule_name: '银行卡号',
    rule_type: 'builtin',
    category: '个人信息',
    pattern: '(?<![0-9])(62|60|58|56|55|53|52|51|50|49|48|47|46|45|44|43|42|41|40)\\d{14,17}(?![0-9])',
    description: '银行卡号，16-19位数字，符合银联标准',
    example: '6222021234567890123'
  },
  {
    rule_name: '电子邮箱',
    rule_type: 'builtin',
    category: '个人信息',
    pattern: '[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}',
    description: '标准电子邮箱地址格式',
    example: 'user@example.com'
  },
  {
    rule_name: '家庭地址',
    rule_type: 'builtin',
    category: '个人信息',
    pattern: '(省|市|区|县|镇|乡|村|路|街|巷|号|栋|单元|室|楼|层|座|弄|里|园|苑|小区|花园|公寓|大厦|广场|中心)[\\u4e00-\\u9fa5\\d]{2,20}(号|室|楼|层|栋|单元)?',
    description: '中文家庭地址，包含省市区街道等关键词',
    example: '北京市朝阳区建国路100号'
  },
  {
    rule_name: '固定电话',
    rule_type: 'builtin',
    category: '个人信息',
    pattern: '(?<![0-9])(0\\d{2,3}-?\\d{7,8})(?![0-9])',
    description: '中国大陆固定电话号码，含区号',
    example: '010-12345678'
  },
  {
    rule_name: '护照号码',
    rule_type: 'builtin',
    category: '个人信息',
    pattern: '(?<![0-9a-zA-Z])([EeDdSsPpGg]\\d{7,8}|[EeDdSsPp]\\d{8})(?![0-9a-zA-Z])',
    description: '中国护照号码，E/D/S/P/G开头+7-8位数字',
    example: 'E12345678'
  },
  {
    rule_name: '社会信用代码',
    rule_type: 'builtin',
    category: '企业商业秘密',
    pattern: '(?<![0-9a-zA-Z])[0-9A-HJ-NPQRTUWXY]{2}\\d{6}[0-9A-HJ-NPQRTUWXY]{10}(?![0-9a-zA-Z])',
    description: '统一社会信用代码，18位',
    example: '91110108MA01ABCD1X'
  },
  {
    rule_name: '金额数据',
    rule_type: 'builtin',
    category: '企业商业秘密',
    pattern: '(人民币|美元|欧元|日元|港币|元|¥|\\$|€|£|￥)?\\s*\\d{1,3}(,\\d{3})*(\\.\\d{1,2})?\\s*(万|亿|万元|亿元|元|美元|欧元)?',
    description: '财务金额数据，含货币符号和单位',
    example: '¥1,234,567.89万元'
  },
  {
    rule_name: '合同编号',
    rule_type: 'builtin',
    category: '企业商业秘密',
    pattern: '(合同|协议|Contract|Agreement)[\\s-]*(编号|No|Number|#)?[\\s:：]*[A-Za-z0-9_-]{4,30}',
    description: '合同/协议编号格式',
    example: '合同编号：HT-2024-00123'
  },
  {
    rule_name: '客户名称',
    rule_type: 'builtin',
    category: '企业商业秘密',
    pattern: '(客户|甲方|乙方|合作方|供应商|Customer|Client)[\\s:：]*[\\u4e00-\\u9fa5a-zA-Z]{2,30}(公司|集团|有限|科技|企业|中心|事务所|银行|保险|证券|基金|信托)?',
    description: '客户/合作方企业名称',
    example: '客户：某某科技有限公司'
  },
  {
    rule_name: 'IP地址',
    rule_type: 'builtin',
    category: '个人信息',
    pattern: '(?<![0-9])((25[0-5]|2[0-4]\\d|1\\d{2}|[1-9]?\\d)\\.){3}(25[0-5]|2[0-4]\\d|1\\d{2}|[1-9]?\\d)(?![0-9])',
    description: 'IPv4地址',
    example: '192.168.1.1'
  }
]

async function migrate() {
  const connection = await mysql.createConnection(dbConfig)
  console.log('数据库连接成功')

  try {
    await connection.query(createRulesTableSQL)
    console.log('✅ sensitive_data_rules 表创建成功')

    await connection.query(createScanResultsTableSQL)
    console.log('✅ sensitive_data_scan_results 表创建成功')

    const [existing] = await connection.query('SELECT COUNT(*) as count FROM sensitive_data_rules')
    if (existing[0].count === 0) {
      const insertSql = `
        INSERT INTO sensitive_data_rules (rule_name, rule_type, category, pattern, description, example)
        VALUES (?, ?, ?, ?, ?, ?)
      `
      for (const rule of builtinRules) {
        await connection.query(insertSql, [
          rule.rule_name, rule.rule_type, rule.category,
          rule.pattern, rule.description, rule.example
        ])
      }
      console.log(`✅ ${builtinRules.length} 条内置规则种子数据插入成功`)
    } else {
      console.log(`ℹ️  规则库已有 ${existing[0].count} 条数据，跳过种子数据`)
    }
  } catch (error) {
    console.error('迁移失败:', error.message)
    throw error
  } finally {
    await connection.end()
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