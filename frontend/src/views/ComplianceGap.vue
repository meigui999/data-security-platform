<template>
  <div class="compliance-gap-page">
    <el-tabs v-model="activeTab" type="border-card">
      <el-tab-pane label="合规自查清单" name="checklist">
        <div class="tab-header">
          <h3>合规自查清单</h3>
          <el-button type="primary" :loading="checklistLoading" @click="fetchChecklist">
            <el-icon><Refresh /></el-icon>刷新清单
          </el-button>
        </div>
        <el-empty v-if="!checklistLoading && checklistCategories.length === 0" description="暂无自查清单" />
        <el-collapse v-else v-model="activeCategories">
          <el-collapse-item
            v-for="(items, category) in checklistData"
            :key="category"
            :name="category"
          >
            <template #title>
              <div class="category-title">
                <el-tag type="primary" effect="dark">{{ category }}</el-tag>
                <span class="category-count">{{ items.length }} 项</span>
              </div>
            </template>
            <el-table :data="items" stripe size="small">
              <el-table-column prop="item_name" label="检查项" min-width="160" />
              <el-table-column prop="description" label="描述" min-width="200" show-overflow-tooltip />
              <el-table-column prop="requirement" label="法规依据" min-width="200" show-overflow-tooltip />
              <el-table-column prop="check_method" label="检查方法" min-width="180" show-overflow-tooltip />
              <el-table-column prop="weight" label="权重" width="70" align="center">
                <template #default="{ row }">
                  <el-tag :type="row.weight >= 3 ? 'danger' : 'warning'" size="small">{{ row.weight }}</el-tag>
                </template>
              </el-table-column>
              <el-table-column prop="is_required" label="必须项" width="80" align="center">
                <template #default="{ row }">
                  <el-tag :type="row.is_required ? 'danger' : 'info'" size="small">
                    {{ row.is_required ? '是' : '否' }}
                  </el-tag>
                </template>
              </el-table-column>
            </el-table>
          </el-collapse-item>
        </el-collapse>
      </el-tab-pane>

      <el-tab-pane label="合规扫描" name="scan">
        <div class="tab-header">
          <h3>自动合规扫描</h3>
          <div class="tab-header-actions">
            <el-select v-model="selectedScanId" placeholder="选择历史扫描" clearable style="width: 280px" @change="handleScanSelect">
              <el-option
                v-for="scan in scanHistory"
                :key="scan.scan_id"
                :label="`${scan.scan_id} (${formatDate(scan.scanned_at)})`"
                :value="scan.scan_id"
              />
            </el-select>
            <el-button type="primary" :loading="scanning" @click="runScan">
              <el-icon><Search /></el-icon>开始扫描
            </el-button>
          </div>
        </div>

        <el-empty v-if="!scanning && scanResults.length === 0 && !selectedScanId" description="点击「开始扫描」自动检测系统配置和数据处理活动" />

        <div v-if="scanResults.length > 0" class="scan-summary">
          <el-row :gutter="16">
            <el-col :span="6">
              <el-card shadow="hover" class="stat-card">
                <div class="stat-value">{{ scanResults.length }}</div>
                <div class="stat-label">检查项总数</div>
              </el-card>
            </el-col>
            <el-col :span="6">
              <el-card shadow="hover" class="stat-card stat-pass">
                <div class="stat-value">{{ scanStats.pass }}</div>
                <div class="stat-label">通过</div>
              </el-card>
            </el-col>
            <el-col :span="6">
              <el-card shadow="hover" class="stat-card stat-fail">
                <div class="stat-value">{{ scanStats.fail }}</div>
                <div class="stat-label">不符合</div>
              </el-card>
            </el-col>
            <el-col :span="6">
              <el-card shadow="hover" class="stat-card stat-partial">
                <div class="stat-value">{{ scanStats.partial }}</div>
                <div class="stat-label">部分符合</div>
              </el-card>
            </el-col>
          </el-row>
        </div>

        <el-table v-if="scanResults.length > 0" :data="scanResults" stripe class="scan-table">
          <el-table-column prop="category" label="类别" width="120" />
          <el-table-column prop="item_name" label="检查项" min-width="160" />
          <el-table-column prop="status" label="结果" width="100" align="center">
            <template #default="{ row }">
              <el-tag :type="statusTagType(row.status)" size="small">
                {{ statusLabel(row.status) }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column prop="risk_level" label="风险等级" width="100" align="center">
            <template #default="{ row }">
              <el-tag :type="riskTagType(row.risk_level)" size="small" v-if="row.status !== 'pass'">
                {{ row.risk_level }}
              </el-tag>
              <span v-else>-</span>
            </template>
          </el-table-column>
          <el-table-column prop="finding" label="发现的问题" min-width="200" show-overflow-tooltip />
          <el-table-column prop="evidence" label="证据说明" min-width="180" show-overflow-tooltip />
          <el-table-column label="整改指引" min-width="180">
            <template #default="{ row }">
              <div v-if="row.status === 'pass'" class="guide-pass">—</div>
              <div v-else class="guide-content">
                <div class="guide-text">{{ getGuideText(row.item_name) }}</div>
                <el-button
                  v-if="getGuideRoute(row.item_name)"
                  link
                  type="primary"
                  size="small"
                  @click="navigateToGuide(row.item_name)"
                >
                  <el-icon><Link /></el-icon>前往整改
                </el-button>
              </div>
            </template>
          </el-table-column>
          <el-table-column label="操作" width="80" align="center" fixed="right">
            <template #default="{ row }">
              <el-button link type="primary" size="small" @click="openEditScanResult(row)">编辑</el-button>
            </template>
          </el-table-column>
        </el-table>

        <div v-if="scanResults.length > 0" class="generate-section">
          <el-button type="success" :loading="generating" @click="showGenerateDialog">
            <el-icon><Document /></el-icon>生成合规差距报告
          </el-button>
        </div>
      </el-tab-pane>

      <el-tab-pane label="差距报告" name="reports">
        <div class="tab-header">
          <h3>合规差距报告</h3>
          <el-button type="primary" @click="fetchReports">
            <el-icon><Refresh /></el-icon>刷新
          </el-button>
        </div>

        <el-empty v-if="reports.length === 0" description="暂无合规差距报告，请先执行扫描并生成报告" />

        <el-table v-else :data="reports" stripe @row-click="viewReport">
          <el-table-column prop="report_name" label="报告名称" min-width="200" />
          <el-table-column prop="scan_id" label="扫描批次" width="200" />
          <el-table-column label="合规率" width="120" align="center">
            <template #default="{ row }">
              <el-progress
                :percentage="Number(row.compliance_rate)"
                :status="Number(row.compliance_rate) >= 80 ? 'success' : Number(row.compliance_rate) >= 60 ? 'warning' : 'exception'"
                :stroke-width="16"
              />
            </template>
          </el-table-column>
          <el-table-column label="通过/不符合/部分" width="180" align="center">
            <template #default="{ row }">
              <span class="text-success">{{ row.pass_count }}</span>
              <span class="text-divider">/</span>
              <span class="text-danger">{{ row.fail_count }}</span>
              <span class="text-divider">/</span>
              <span class="text-warning">{{ row.partial_count }}</span>
            </template>
          </el-table-column>
          <el-table-column prop="generated_at" label="生成时间" width="180">
            <template #default="{ row }">
              {{ formatDate(row.generated_at) }}
            </template>
          </el-table-column>
          <el-table-column label="操作" width="100" align="center">
            <template #default="{ row }">
              <el-button link type="primary" @click.stop="viewReport(row)">查看</el-button>
            </template>
          </el-table-column>
        </el-table>

        <div v-if="reportsPagination.total > reportsPagination.limit" class="pagination-wrap">
          <el-pagination
            v-model:current-page="reportsPagination.page"
            :page-size="reportsPagination.limit"
            :total="reportsPagination.total"
            layout="prev, pager, next"
            @current-change="fetchReports"
          />
        </div>
      </el-tab-pane>
    </el-tabs>

    <el-dialog v-model="generateDialogVisible" title="生成合规差距报告" width="500px">
      <el-form :model="generateForm" label-width="100px">
        <el-form-item label="扫描批次">
          <el-input :value="currentScanId" disabled />
        </el-form-item>
        <el-form-item label="报告名称">
          <el-input v-model="generateForm.reportName" placeholder="可选，默认自动生成" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="generateDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="generating" @click="generateReport">确认生成</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="editScanDialogVisible" title="编辑扫描结果" width="520px" :close-on-click-modal="false">
      <el-form ref="editScanFormRef" :model="editScanForm" label-width="90px">
        <el-form-item label="检查项">
          <el-input :model-value="editScanForm.item_name" disabled />
        </el-form-item>
        <el-form-item label="扫描结果" prop="status">
          <el-select v-model="editScanForm.status" class="full-width">
            <el-option label="通过" value="pass" />
            <el-option label="不符合" value="fail" />
            <el-option label="部分符合" value="partial" />
            <el-option label="不适用" value="not_applicable" />
          </el-select>
        </el-form-item>
        <el-form-item label="风险等级" prop="risk_level">
          <el-select v-model="editScanForm.risk_level" class="full-width">
            <el-option label="严重" value="CRITICAL" />
            <el-option label="高" value="HIGH" />
            <el-option label="中" value="MEDIUM" />
            <el-option label="低" value="LOW" />
          </el-select>
        </el-form-item>
        <el-form-item label="发现的问题" prop="finding">
          <el-input v-model="editScanForm.finding" type="textarea" :rows="2" placeholder="描述发现的问题" />
        </el-form-item>
        <el-form-item label="证据说明" prop="evidence">
          <el-input v-model="editScanForm.evidence" type="textarea" :rows="2" placeholder="补充证据说明" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="editScanDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="editScanSaving" @click="saveScanResult">保存</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="reportDialogVisible" :title="currentReport?.report_name || '报告详情'" width="900px" top="5vh">
      <div v-if="currentReport" class="report-detail">
        <el-descriptions :column="3" border>
          <el-descriptions-item label="合规率">
            <el-progress
              :percentage="Number(currentReport.compliance_rate)"
              :status="Number(currentReport.compliance_rate) >= 80 ? 'success' : Number(currentReport.compliance_rate) >= 60 ? 'warning' : 'exception'"
              :stroke-width="16"
              style="width: 200px"
            />
          </el-descriptions-item>
          <el-descriptions-item label="检查项总数">{{ currentReport.total_items }}</el-descriptions-item>
          <el-descriptions-item label="通过">{{ currentReport.pass_count }}</el-descriptions-item>
          <el-descriptions-item label="不符合">{{ currentReport.fail_count }}</el-descriptions-item>
          <el-descriptions-item label="部分符合">{{ currentReport.partial_count }}</el-descriptions-item>
          <el-descriptions-item label="生成时间">{{ formatDate(currentReport.generated_at) }}</el-descriptions-item>
        </el-descriptions>

        <el-divider content-position="left">报告摘要</el-divider>
        <el-alert :title="currentReport.summary" type="info" :closable="false" />

        <el-divider content-position="left">不符合项</el-divider>
        <el-empty v-if="!currentReport.non_conformities || currentReport.non_conformities.length === 0" description="无不符项" />
        <el-table v-else :data="currentReport.non_conformities" stripe size="small">
          <el-table-column prop="category" label="类别" width="120" />
          <el-table-column prop="item" label="检查项" min-width="150" />
          <el-table-column prop="status" label="状态" width="90" align="center">
            <template #default="{ row }">
              <el-tag :type="row.status === '不符合' ? 'danger' : 'warning'" size="small">{{ row.status }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column prop="riskLevel" label="风险等级" width="90" align="center">
            <template #default="{ row }">
              <el-tag :type="riskTagType(row.riskLevel)" size="small">{{ row.riskLevel }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column prop="finding" label="发现的问题" min-width="180" show-overflow-tooltip />
        </el-table>

        <el-divider content-position="left">整改建议</el-divider>
        <el-empty v-if="!currentReport.remediation_suggestions || currentReport.remediation_suggestions.length === 0" description="无整改建议" />
        <el-timeline v-else>
          <el-timeline-item
            v-for="(item, index) in currentReport.remediation_suggestions"
            :key="index"
            :type="item.riskLevel === 'CRITICAL' ? 'danger' : item.riskLevel === 'HIGH' ? 'warning' : 'primary'"
            :hollow="item.riskLevel !== 'CRITICAL'"
          >
            <div class="remediation-item">
              <div class="remediation-header">
                <el-tag :type="riskTagType(item.riskLevel)" size="small">{{ item.priority }}优先级</el-tag>
                <span class="remediation-category">{{ item.category }}</span>
              </div>
              <div class="remediation-title">{{ item.item }}</div>
              <div class="remediation-suggestion">{{ item.suggestion }}</div>
            </div>
          </el-timeline-item>
        </el-timeline>
      </div>
    </el-dialog>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { Refresh, Search, Document, Link } from '@element-plus/icons-vue'
import request from '@/utils/request'

const router = useRouter()

const activeTab = ref('checklist')
const activeCategories = ref([])

const checklistLoading = ref(false)
const checklistData = ref({})
const checklistCategories = computed(() => Object.keys(checklistData.value))

const scanning = ref(false)
const scanResults = ref([])
const scanHistory = ref([])
const selectedScanId = ref('')
const currentScanId = ref('')

const scanStats = computed(() => {
  const pass = scanResults.value.filter(r => r.status === 'pass').length
  const fail = scanResults.value.filter(r => r.status === 'fail').length
  const partial = scanResults.value.filter(r => r.status === 'partial').length
  return { pass, fail, partial }
})

const generating = ref(false)
const generateDialogVisible = ref(false)
const generateForm = reactive({ reportName: '' })

const reports = ref([])
const reportsPagination = reactive({ page: 1, limit: 10, total: 0, pages: 0 })

const reportDialogVisible = ref(false)
const currentReport = ref(null)

const editScanDialogVisible = ref(false)
const editScanFormRef = ref(null)
const editScanSaving = ref(false)
const editScanForm = reactive({
  id: null,
  item_name: '',
  status: '',
  risk_level: '',
  finding: '',
  evidence: ''
})

const statusTagType = (status) => {
  const map = { pass: 'success', fail: 'danger', partial: 'warning', not_applicable: 'info' }
  return map[status] || 'info'
}

const statusLabel = (status) => {
  const map = { pass: '通过', fail: '不符合', partial: '部分符合', not_applicable: '不适用' }
  return map[status] || status
}

const riskTagType = (level) => {
  const map = { CRITICAL: 'danger', HIGH: 'warning', MEDIUM: 'primary', LOW: 'info' }
  return map[level] || 'info'
}

const formatDate = (dateStr) => {
  if (!dateStr) return '-'
  return new Date(dateStr).toLocaleString('zh-CN')
}

const fetchChecklist = async () => {
  try {
    checklistLoading.value = true
    const { data } = await request.get('/api/compliance/checklist')
    checklistData.value = data.data || {}
    activeCategories.value = Object.keys(checklistData.value)
  } catch (error) {
    const msg = error.response?.data?.error || error.response?.data?.message || '获取自查清单失败'
    ElMessage.error(msg)
  } finally {
    checklistLoading.value = false
  }
}

const fetchScanHistory = async () => {
  try {
    const { data } = await request.get('/api/compliance/scan-history', { params: { page: 1, limit: 50 } })
    scanHistory.value = data.data || []
  } catch (error) {
    console.error('获取扫描历史失败:', error)
  }
}

const runScan = async () => {
  try {
    scanning.value = true
    scanResults.value = []
    selectedScanId.value = ''
    const { data } = await request.post('/api/compliance/scan')
    currentScanId.value = data.data.scanId
    ElMessage.success('合规扫描完成')
    await fetchScanResults(data.data.scanId)
    await fetchScanHistory()
  } catch (error) {
    const msg = error.response?.data?.error || error.response?.data?.message || '合规扫描失败'
    ElMessage.error(msg)
  } finally {
    scanning.value = false
  }
}

const fetchScanResults = async (scanId) => {
  try {
    const { data } = await request.get(`/api/compliance/scan-results/${scanId}`)
    scanResults.value = data.data || []
  } catch (error) {
    const msg = error.response?.data?.error || error.response?.data?.message || '获取扫描结果失败'
    ElMessage.error(msg)
  }
}

const handleScanSelect = async (scanId) => {
  if (!scanId) {
    scanResults.value = []
    currentScanId.value = ''
    return
  }
  currentScanId.value = scanId
  await fetchScanResults(scanId)
}

const showGenerateDialog = () => {
  generateForm.reportName = ''
  generateDialogVisible.value = true
}

const generateReport = async () => {
  try {
    generating.value = true
    await request.post('/api/compliance/reports/generate', {
      scanId: currentScanId.value,
      reportName: generateForm.reportName || undefined
    })
    ElMessage.success('合规差距报告生成成功')
    generateDialogVisible.value = false
    activeTab.value = 'reports'
    await fetchReports()
  } catch (error) {
    const msg = error.response?.data?.error || error.response?.data?.message || '生成报告失败'
    ElMessage.error(msg)
  } finally {
    generating.value = false
  }
}

const fetchReports = async () => {
  try {
    const { data } = await request.get('/api/compliance/reports', {
      params: { page: reportsPagination.page, limit: reportsPagination.limit }
    })
    reports.value = data.data || []
    if (data.pagination) {
      reportsPagination.total = data.pagination.total
      reportsPagination.pages = data.pagination.pages
    }
  } catch (error) {
    const msg = error.response?.data?.error || error.response?.data?.message || '获取报告列表失败'
    ElMessage.error(msg)
  }
}

const viewReport = async (row) => {
  try {
    const { data } = await request.get(`/api/compliance/reports/${row.id}`)
    currentReport.value = data.data
    reportDialogVisible.value = true
  } catch (error) {
    const msg = error.response?.data?.error || error.response?.data?.message || '获取报告详情失败'
    ElMessage.error(msg)
  }
}

const openEditScanResult = (row) => {
  editScanForm.id = row.id
  editScanForm.item_name = row.item_name
  editScanForm.status = row.status
  editScanForm.risk_level = row.risk_level
  editScanForm.finding = row.finding || ''
  editScanForm.evidence = row.evidence || ''
  editScanDialogVisible.value = true
}

const saveScanResult = async () => {
  try {
    editScanSaving.value = true
    await request.put(`/api/compliance/scan-results/${editScanForm.id}`, {
      status: editScanForm.status,
      risk_level: editScanForm.risk_level,
      finding: editScanForm.finding,
      evidence: editScanForm.evidence
    })
    ElMessage.success('扫描结果更新成功')
    editScanDialogVisible.value = false
    if (currentScanId.value) {
      await fetchScanResults(currentScanId.value)
    }
  } catch (error) {
    const msg = error.response?.data?.error || error.response?.data?.message || '更新扫描结果失败'
    ElMessage.error(msg)
  } finally {
    editScanSaving.value = false
  }
}

const guideMap = {
  '数据资产分类标识': { text: '在「数据资产管理」中为每个资产设置敏感等级', route: '/assets' },
  '敏感数据加密存储': { text: '在「数据资产管理」中编辑L3/L4资产描述以触发加密', route: '/assets' },
  '数据分级标识准确性': { text: '在「数据资产管理」中检查并修正资产分级', route: '/assets' },
  '基于角色的访问控制': { text: '在「账号管理」中确保至少配置2种角色', route: '/accounts' },
  '最小权限原则': { text: '在「审计日志」中审查越权访问记录并调整权限', route: '/audit-logs' },
  '特权账号管理': { text: '在「账号管理」中控制管理员数量不超过3个', route: '/accounts' },
  '操作日志完整性': { text: '在「审计日志」中确认系统已记录操作日志', route: '/audit-logs' },
  '日志防篡改': { text: '需人工确认日志存储安全性', route: null },
  '异常行为告警': { text: '在「风险告警」中处理未处理的风险告警', route: '/risk-alerts' },
  '数据采集合规': { text: '需人工审查数据采集流程合规性', route: null },
  '数据存储期限': { text: '需人工制定数据保留策略', route: null },
  '数据删除机制': { text: '需人工建立数据删除/销毁流程', route: null },
  '安全策略覆盖度': { text: '在「合规自检」中为所有资产配置安全策略', route: '/compliance' },
  '策略执行有效性': { text: '在「合规自检」中检查并更新安全策略', route: '/compliance' },
  '应急预案': { text: '需人工制定应急预案并定期演练', route: null }
}

const getGuideText = (itemName) => {
  return guideMap[itemName]?.text || '需人工评估处理'
}

const getGuideRoute = (itemName) => {
  return guideMap[itemName]?.route || null
}

const navigateToGuide = (itemName) => {
  const route = getGuideRoute(itemName)
  if (route) {
    router.push(route)
  }
}

onMounted(() => {
  fetchChecklist()
  fetchScanHistory()
  fetchReports()
})
</script>

<style scoped>
.compliance-gap-page {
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

.category-title {
  display: flex;
  align-items: center;
  gap: 12px;
}

.category-count {
  color: #94a3b8;
  font-size: 13px;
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

.stat-pass .stat-value { color: #22c55e; }
.stat-fail .stat-value { color: #ef4444; }
.stat-partial .stat-value { color: #f59e0b; }

.scan-table {
  margin-top: 16px;
}

.generate-section {
  margin-top: 20px;
  text-align: center;
}

.text-success { color: #22c55e; font-weight: 600; }
.text-danger { color: #ef4444; font-weight: 600; }
.text-warning { color: #f59e0b; font-weight: 600; }
.text-divider { color: #cbd5e1; margin: 0 4px; }

.pagination-wrap {
  margin-top: 16px;
  display: flex;
  justify-content: center;
}

.report-detail {
  max-height: 65vh;
  overflow-y: auto;
}

.remediation-item {
  padding: 4px 0;
}

.remediation-header {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 4px;
}

.remediation-category {
  font-size: 12px;
  color: #94a3b8;
}

.remediation-title {
  font-weight: 600;
  color: #1e293b;
  margin-bottom: 4px;
}

.remediation-suggestion {
  font-size: 13px;
  color: #475569;
  line-height: 1.6;
}

.full-width {
  width: 100%;
}

.guide-pass {
  color: #94a3b8;
}

.guide-content {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.guide-text {
  font-size: 12px;
  color: #475569;
  line-height: 1.5;
}
</style>