<template>
  <div class="sensitive-data-page">
    <el-tabs v-model="activeTab" type="border-card">
      <el-tab-pane label="规则库管理" name="rules">
        <div class="tab-header">
          <h3>敏感数据规则库</h3>
          <div class="tab-header-actions">
            <el-select v-model="filterCategory" placeholder="按分类筛选" clearable style="width: 160px" @change="fetchRules">
              <el-option label="个人信息" value="个人信息" />
              <el-option label="企业商业秘密" value="企业商业秘密" />
            </el-select>
            <el-button type="primary" @click="showAddRuleDialog" v-if="isAdmin">
              <el-icon><Plus /></el-icon>添加自定义规则
            </el-button>
          </div>
        </div>

        <el-table :data="rules" stripe v-loading="rulesLoading">
          <el-table-column prop="rule_name" label="规则名称" min-width="140" />
          <el-table-column label="类型" width="90" align="center">
            <template #default="{ row }">
              <el-tag :type="row.rule_type === 'builtin' ? 'info' : 'success'" size="small">
                {{ row.rule_type === 'builtin' ? '内置' : '自定义' }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column prop="category" label="分类" width="120" align="center">
            <template #default="{ row }">
              <el-tag :type="row.category === '个人信息' ? 'warning' : 'primary'" size="small">
                {{ row.category }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column prop="pattern" label="正则表达式" min-width="220" show-overflow-tooltip />
          <el-table-column prop="description" label="描述" min-width="160" show-overflow-tooltip />
          <el-table-column prop="example" label="示例" width="160" show-overflow-tooltip />
          <el-table-column label="状态" width="80" align="center">
            <template #default="{ row }">
              <el-switch
                :model-value="!!row.is_active"
                :disabled="!isAdmin"
                @change="(val) => handleToggleRule(row, val)"
                size="small"
              />
            </template>
          </el-table-column>
          <el-table-column label="操作" width="120" align="center" v-if="isAdmin">
            <template #default="{ row }">
              <template v-if="row.rule_type === 'custom'">
                <el-button link type="primary" size="small" @click="showEditRuleDialog(row)">编辑</el-button>
                <el-button link type="danger" size="small" @click="handleDeleteRule(row)">删除</el-button>
              </template>
              <span v-else class="text-muted">-</span>
            </template>
          </el-table-column>
        </el-table>
      </el-tab-pane>

      <el-tab-pane label="敏感数据扫描" name="scan">
        <div class="tab-header">
          <h3>敏感数据扫描</h3>
          <div class="tab-header-actions">
            <el-select v-model="selectedScanId" placeholder="选择历史扫描" clearable style="width: 280px" @change="handleScanSelect">
              <el-option
                v-for="scan in scanHistory"
                :key="scan.scan_id"
                :label="`${scan.scan_id} (${formatDate(scan.scanned_at)})`"
                :value="scan.scan_id"
              />
            </el-select>
            <el-button type="primary" :loading="scanning" @click="showScanConfigDialog">
              <el-icon><Search /></el-icon>开始扫描
            </el-button>
          </div>
        </div>

        <el-empty v-if="!scanning && scanResults.length === 0 && !selectedScanId" description="点击「开始扫描」自动识别数据资产中的敏感数据" />

        <div v-if="scanResults.length > 0" class="scan-summary">
          <el-row :gutter="16">
            <el-col :span="6">
              <el-card shadow="hover" class="stat-card">
                <div class="stat-value">{{ scanResults.length }}</div>
                <div class="stat-label">命中记录</div>
              </el-card>
            </el-col>
            <el-col :span="6">
              <el-card shadow="hover" class="stat-card stat-warn">
                <div class="stat-value">{{ affectedAssets }}</div>
                <div class="stat-label">涉及资产</div>
              </el-card>
            </el-col>
            <el-col :span="6">
              <el-card shadow="hover" class="stat-card stat-info">
                <div class="stat-value">{{ triggeredRules }}</div>
                <div class="stat-label">触发规则</div>
              </el-card>
            </el-col>
            <el-col :span="6">
              <el-card shadow="hover" class="stat-card stat-danger">
                <div class="stat-value">{{ totalMatches }}</div>
                <div class="stat-label">匹配总数</div>
              </el-card>
            </el-col>
          </el-row>
        </div>

        <el-table v-if="scanResults.length > 0" :data="scanResults" stripe class="scan-table">
          <el-table-column prop="rule_name" label="触发规则" width="130" />
          <el-table-column prop="category" label="分类" width="110" align="center">
            <template #default="{ row }">
              <el-tag :type="row.category === '个人信息' ? 'warning' : 'primary'" size="small">
                {{ row.category }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column prop="asset_name" label="资产名称" min-width="150" show-overflow-tooltip />
          <el-table-column prop="sensitivity_level" label="敏感级别" width="90" align="center">
            <template #default="{ row }">
              <el-tag v-if="row.sensitivity_level" :type="levelTagType(row.sensitivity_level)" size="small">
                {{ row.sensitivity_level }}
              </el-tag>
              <span v-else>-</span>
            </template>
          </el-table-column>
          <el-table-column prop="matched_content" label="匹配内容（脱敏）" min-width="220" show-overflow-tooltip />
          <el-table-column prop="match_count" label="匹配次数" width="90" align="center">
            <template #default="{ row }">
              <el-tag type="danger" size="small">{{ row.match_count }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column label="扫描时间" width="170">
            <template #default="{ row }">
              {{ formatDate(row.scanned_at) }}
            </template>
          </el-table-column>
        </el-table>
      </el-tab-pane>

      <el-tab-pane label="统计概览" name="statistics">
        <div class="tab-header">
          <h3>敏感数据统计概览</h3>
          <el-button type="primary" @click="fetchStatistics">
            <el-icon><Refresh /></el-icon>刷新
          </el-button>
        </div>

        <el-empty v-if="!stats.overview || stats.overview.total_hits === 0" description="暂无扫描数据，请先执行敏感数据扫描" />

        <template v-if="stats.overview && stats.overview.total_hits > 0">
          <el-row :gutter="16" class="stats-overview">
            <el-col :span="6">
              <el-card shadow="hover" class="stat-card">
                <div class="stat-value">{{ stats.overview.total_hits }}</div>
                <div class="stat-label">累计命中</div>
              </el-card>
            </el-col>
            <el-col :span="6">
              <el-card shadow="hover" class="stat-card">
                <div class="stat-value">{{ stats.overview.total_matches }}</div>
                <div class="stat-label">匹配总数</div>
              </el-card>
            </el-col>
            <el-col :span="6">
              <el-card shadow="hover" class="stat-card">
                <div class="stat-value">{{ stats.overview.affected_assets }}</div>
                <div class="stat-label">涉及资产</div>
              </el-card>
            </el-col>
            <el-col :span="6">
              <el-card shadow="hover" class="stat-card">
                <div class="stat-value">{{ stats.overview.triggered_rules }}</div>
                <div class="stat-label">触发规则</div>
              </el-card>
            </el-col>
          </el-row>

          <el-row :gutter="16" class="stats-charts">
            <el-col :span="12">
              <el-card>
                <template #header><div class="panel-title">按规则统计</div></template>
                <el-table :data="stats.byRule" stripe size="small" max-height="360">
                  <el-table-column prop="rule_name" label="规则名称" min-width="130" />
                  <el-table-column prop="category" label="分类" width="100" align="center">
                    <template #default="{ row }">
                      <el-tag :type="row.category === '个人信息' ? 'warning' : 'primary'" size="small">
                        {{ row.category }}
                      </el-tag>
                    </template>
                  </el-table-column>
                  <el-table-column prop="hit_count" label="命中次数" width="90" align="center" sortable />
                  <el-table-column prop="total_matches" label="匹配总数" width="90" align="center" sortable />
                </el-table>
              </el-card>
            </el-col>
            <el-col :span="12">
              <el-card>
                <template #header><div class="panel-title">按资产统计</div></template>
                <el-table :data="stats.byAsset" stripe size="small" max-height="360">
                  <el-table-column prop="asset_name" label="资产名称" min-width="140" show-overflow-tooltip />
                  <el-table-column prop="sensitivity_level" label="敏感级别" width="90" align="center">
                    <template #default="{ row }">
                      <el-tag v-if="row.sensitivity_level" :type="levelTagType(row.sensitivity_level)" size="small">
                        {{ row.sensitivity_level }}
                      </el-tag>
                    </template>
                  </el-table-column>
                  <el-table-column prop="total_matches" label="匹配总数" width="90" align="center" sortable />
                  <el-table-column prop="triggered_rules" label="触发规则" width="90" align="center" sortable />
                </el-table>
              </el-card>
            </el-col>
          </el-row>

          <el-row :gutter="16" class="stats-charts" v-if="stats.byCategory && stats.byCategory.length > 0">
            <el-col :span="24">
              <el-card>
                <template #header><div class="panel-title">按分类统计</div></template>
                <el-table :data="stats.byCategory" stripe size="small">
                  <el-table-column prop="category" label="分类" width="150" align="center">
                    <template #default="{ row }">
                      <el-tag :type="row.category === '个人信息' ? 'warning' : 'primary'" size="small">
                        {{ row.category }}
                      </el-tag>
                    </template>
                  </el-table-column>
                  <el-table-column prop="scan_count" label="扫描次数" width="120" align="center" />
                  <el-table-column prop="total_matches" label="匹配总数" width="120" align="center" sortable />
                  <el-table-column prop="affected_assets" label="涉及资产" width="120" align="center" sortable />
                </el-table>
              </el-card>
            </el-col>
          </el-row>
        </template>
      </el-tab-pane>
    </el-tabs>

    <el-dialog v-model="ruleDialogVisible" :title="editingRule ? '编辑自定义规则' : '添加自定义规则'" width="560px">
      <el-form :model="ruleForm" label-width="110px" :rules="ruleFormRules" ref="ruleFormRef">
        <el-form-item label="规则名称" prop="ruleName">
          <el-input v-model="ruleForm.ruleName" placeholder="如：车牌号码" maxlength="50" />
        </el-form-item>
        <el-form-item label="分类" prop="category">
          <el-select v-model="ruleForm.category" placeholder="选择分类" style="width: 100%">
            <el-option label="个人信息" value="个人信息" />
            <el-option label="企业商业秘密" value="企业商业秘密" />
          </el-select>
        </el-form-item>
        <el-form-item label="正则表达式" prop="pattern">
          <el-input v-model="ruleForm.pattern" placeholder="如：\d{6}" type="textarea" :rows="3" />
          <div class="form-tip">支持 JavaScript 正则表达式语法</div>
        </el-form-item>
        <el-form-item label="描述">
          <el-input v-model="ruleForm.description" placeholder="规则说明" maxlength="200" />
        </el-form-item>
        <el-form-item label="示例">
          <el-input v-model="ruleForm.example" placeholder="匹配示例" maxlength="100" />
        </el-form-item>
        <el-form-item v-if="ruleForm.pattern" label="测试匹配">
          <div class="regex-test">
            <el-input v-model="testInput" placeholder="输入测试文本" size="small" />
            <el-tag v-if="testResult !== null" :type="testResult ? 'success' : 'danger'" size="small" class="test-tag">
              {{ testResult ? '匹配成功' : '不匹配' }}
            </el-tag>
          </div>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="ruleDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="submitRuleForm">{{ editingRule ? '保存' : '添加' }}</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="scanConfigVisible" title="扫描配置" width="500px">
      <el-form label-width="100px">
        <el-form-item label="选择规则">
          <div class="rule-check-group">
            <el-checkbox
              v-model="selectAllRules"
              :indeterminate="isIndeterminate"
              @change="handleSelectAllRules"
            >
              全选
            </el-checkbox>
            <el-checkbox-group v-model="selectedRuleIds" class="rule-check-list">
              <el-checkbox
                v-for="rule in activeRules"
                :key="rule.id"
                :label="rule.id"
                :value="rule.id"
              >
                <el-tag :type="rule.category === '个人信息' ? 'warning' : 'primary'" size="small" class="rule-check-tag">
                  {{ rule.category }}
                </el-tag>
                {{ rule.rule_name }}
              </el-checkbox>
            </el-checkbox-group>
          </div>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="scanConfigVisible = false">取消</el-button>
        <el-button type="primary" :loading="scanning" @click="runScan">开始扫描</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Refresh, Search, Plus } from '@element-plus/icons-vue'
import request from '@/utils/request'
import { useUserStore } from '@/stores/user'

const userStore = useUserStore()
const isAdmin = computed(() => userStore.role === 'admin')
const activeTab = ref('rules')

const rules = ref([])
const rulesLoading = ref(false)
const filterCategory = ref('')

const ruleDialogVisible = ref(false)
const editingRule = ref(null)
const ruleFormRef = ref(null)
const ruleForm = reactive({ ruleName: '', category: '', pattern: '', description: '', example: '' })
const ruleFormRules = {
  ruleName: [{ required: true, message: '请输入规则名称', trigger: 'blur' }],
  category: [{ required: true, message: '请选择分类', trigger: 'change' }],
  pattern: [{ required: true, message: '请输入正则表达式', trigger: 'blur' }]
}
const testInput = ref('')
const testResult = ref(null)

watch(
  () => [ruleForm.pattern, testInput.value],
  () => {
    if (!ruleForm.pattern || !testInput.value) {
      testResult.value = null
      return
    }
    try {
      const regex = new RegExp(ruleForm.pattern)
      testResult.value = regex.test(testInput.value)
    } catch {
      testResult.value = null
    }
  }
)

const scanning = ref(false)
const scanConfigVisible = ref(false)
const activeRules = ref([])
const selectedRuleIds = ref([])
const selectAllRules = ref(true)
const isIndeterminate = computed(() => {
  const len = selectedRuleIds.value.length
  return len > 0 && len < activeRules.value.length
})

const scanResults = ref([])
const scanHistory = ref([])
const selectedScanId = ref('')

const affectedAssets = computed(() => new Set(scanResults.value.map(r => r.asset_name).filter(Boolean)).size)
const triggeredRules = computed(() => new Set(scanResults.value.map(r => r.rule_name)).size)
const totalMatches = computed(() => scanResults.value.reduce((sum, r) => sum + (r.match_count || 0), 0))

const stats = reactive({ overview: null, byCategory: [], byRule: [], byAsset: [] })

const levelTagType = (level) => {
  const map = { L1: 'info', L2: 'success', L3: 'warning', L4: 'danger' }
  return map[level] || 'info'
}

const formatDate = (dateStr) => {
  if (!dateStr) return '-'
  return new Date(dateStr).toLocaleString('zh-CN')
}

const fetchRules = async () => {
  try {
    rulesLoading.value = true
    const params = {}
    if (filterCategory.value) params.category = filterCategory.value
    const { data } = await request.get('/api/sensitive/rules/all', { params })
    rules.value = data.data || []
  } catch (error) {
    const msg = error.response?.data?.error || '获取规则列表失败'
    ElMessage.error(msg)
  } finally {
    rulesLoading.value = false
  }
}

const fetchActiveRules = async () => {
  try {
    const { data } = await request.get('/api/sensitive/rules')
    activeRules.value = data.data || []
    selectedRuleIds.value = activeRules.value.map(r => r.id)
    selectAllRules.value = true
  } catch (error) {
    console.error('获取活跃规则失败:', error)
  }
}

const showAddRuleDialog = () => {
  editingRule.value = null
  Object.assign(ruleForm, { ruleName: '', category: '', pattern: '', description: '', example: '' })
  testInput.value = ''
  testResult.value = null
  ruleDialogVisible.value = true
}

const showEditRuleDialog = (row) => {
  editingRule.value = row
  Object.assign(ruleForm, {
    ruleName: row.rule_name,
    category: row.category,
    pattern: row.pattern,
    description: row.description || '',
    example: row.example || ''
  })
  testInput.value = ''
  testResult.value = null
  ruleDialogVisible.value = true
}

const submitRuleForm = async () => {
  const valid = await ruleFormRef.value?.validate().catch(() => false)
  if (!valid) return

  try {
    if (editingRule.value) {
      await request.put(`/api/sensitive/rules/${editingRule.value.id}`, { ...ruleForm })
      ElMessage.success('规则更新成功')
    } else {
      await request.post('/api/sensitive/rules', { ...ruleForm })
      ElMessage.success('自定义规则添加成功')
    }
    ruleDialogVisible.value = false
    await fetchRules()
    await fetchActiveRules()
  } catch (error) {
    const msg = error.response?.data?.error || '操作失败'
    ElMessage.error(msg)
  }
}

const handleToggleRule = async (row, val) => {
  try {
    await request.put(`/api/sensitive/rules/${row.id}/toggle`, { isActive: val })
    row.is_active = val ? 1 : 0
    ElMessage.success(`规则已${val ? '启用' : '禁用'}`)
    await fetchActiveRules()
  } catch (error) {
    const msg = error.response?.data?.error || '操作失败'
    ElMessage.error(msg)
  }
}

const handleDeleteRule = async (row) => {
  try {
    await ElMessageBox.confirm(`确定删除自定义规则「${row.rule_name}」吗？`, '确认删除', {
      type: 'warning',
      confirmButtonText: '删除',
      cancelButtonText: '取消'
    })
    await request.delete(`/api/sensitive/rules/${row.id}`)
    ElMessage.success('规则已删除')
    await fetchRules()
    await fetchActiveRules()
  } catch (error) {
    if (error !== 'cancel') {
      const msg = error.response?.data?.error || '删除失败'
      ElMessage.error(msg)
    }
  }
}

const handleSelectAllRules = (val) => {
  selectedRuleIds.value = val ? activeRules.value.map(r => r.id) : []
}

const showScanConfigDialog = async () => {
  await fetchActiveRules()
  scanConfigVisible.value = true
}

const runScan = async () => {
  try {
    scanning.value = true
    scanConfigVisible.value = false
    scanResults.value = []
    selectedScanId.value = ''
    const { data } = await request.post('/api/sensitive/scan', {
      ruleIds: selectedRuleIds.value.length === activeRules.value.length ? null : selectedRuleIds.value
    })
    ElMessage.success(`扫描完成，发现 ${data.data.resultCount} 条敏感数据记录`)
    await fetchScanResults(data.data.scanId)
    await fetchScanHistory()
  } catch (error) {
    const msg = error.response?.data?.error || '扫描失败'
    ElMessage.error(msg)
  } finally {
    scanning.value = false
  }
}

const fetchScanResults = async (scanId) => {
  try {
    const { data } = await request.get(`/api/sensitive/scan-results/${scanId}`)
    scanResults.value = data.data || []
  } catch (error) {
    const msg = error.response?.data?.error || '获取扫描结果失败'
    ElMessage.error(msg)
  }
}

const fetchScanHistory = async () => {
  try {
    const { data } = await request.get('/api/sensitive/scan-history', { params: { page: 1, limit: 50 } })
    scanHistory.value = data.data || []
  } catch (error) {
    console.error('获取扫描历史失败:', error)
  }
}

const handleScanSelect = async (scanId) => {
  if (!scanId) {
    scanResults.value = []
    return
  }
  await fetchScanResults(scanId)
}

const fetchStatistics = async () => {
  try {
    const { data } = await request.get('/api/sensitive/statistics')
    Object.assign(stats, data.data || { overview: null, byCategory: [], byRule: [], byAsset: [] })
  } catch (error) {
    const msg = error.response?.data?.error || '获取统计数据失败'
    ElMessage.error(msg)
  }
}

onMounted(() => {
  fetchRules()
  fetchActiveRules()
  fetchScanHistory()
  fetchStatistics()
})
</script>

<style scoped>
.sensitive-data-page {
  padding: 0;
}

.tab-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 16px;
}

.tab-header h3 {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  color: #1e293b;
}

.tab-header-actions {
  display: flex;
  gap: 12px;
  align-items: center;
}

.text-muted {
  color: #cbd5e1;
}

.scan-summary {
  margin-bottom: 16px;
}

.stat-card {
  text-align: center;
}

.stat-card .stat-value {
  font-size: 28px;
  font-weight: 700;
  color: #1e293b;
}

.stat-card .stat-label {
  font-size: 13px;
  color: #94a3b8;
  margin-top: 4px;
}

.stat-warn .stat-value { color: #f59e0b; }
.stat-info .stat-value { color: #3b82f6; }
.stat-danger .stat-value { color: #ef4444; }

.scan-table {
  margin-top: 16px;
}

.stats-overview {
  margin-bottom: 16px;
}

.stats-charts {
  margin-bottom: 16px;
}

.panel-title {
  font-size: 14px;
  font-weight: 600;
  color: #1e293b;
}

.form-tip {
  font-size: 12px;
  color: #94a3b8;
  margin-top: 4px;
}

.regex-test {
  display: flex;
  gap: 8px;
  align-items: center;
  width: 100%;
}

.regex-test .el-input {
  flex: 1;
}

.test-tag {
  flex-shrink: 0;
}

.rule-check-group {
  width: 100%;
}

.rule-check-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 8px;
  max-height: 300px;
  overflow-y: auto;
}

.rule-check-tag {
  margin-right: 6px;
}
</style>