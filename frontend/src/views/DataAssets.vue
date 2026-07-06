<template>
  <div class="data-assets-page">
    <div class="page-header">
      <div class="page-header-left">
        <h2 class="page-title">数据资产管理</h2>
        <p class="page-subtitle">管理和维护您的数据资产信息，跟踪敏感等级与访问状态</p>
      </div>
      <div class="page-header-right">
        <span class="asset-count">
          共 <strong>{{ displayAssets.length }}</strong> 项资产
        </span>
      </div>
    </div>

    <div class="content-card">
      <div class="toolbar">
        <div class="left-actions">
          <el-button v-if="!isAuditor" class="btn-create" @click="openCreateDialog">
            <span class="btn-icon">+</span>
            新增资产
          </el-button>
          <el-button v-if="isAdmin" class="btn-export" @click="handleExport">
            <span class="btn-icon">↓</span>
            导出
          </el-button>
          <el-button v-if="isAdmin" class="btn-approval" @click="openApprovalDialog">
            <span class="btn-icon">✓</span>
            审批管理
            <el-badge v-if="pendingCount > 0" :value="pendingCount" class="approval-badge" />
          </el-button>
        </div>
        <div class="right-actions">
          <el-input
            v-model="keyword"
            placeholder="按资产名称搜索..."
            clearable
            class="search-input"
            @keyup.enter="fetchAssets"
            @clear="fetchAssets"
          >
            <template #prefix>
              <span class="search-icon">🔍</span>
            </template>
          </el-input>
        </div>
      </div>

      <el-table :data="displayAssets" v-loading="loading" class="asset-table" :header-cell-class-name="headerCellClass">
        <el-table-column prop="id" label="资产ID" width="100" />
        <el-table-column prop="asset_name" label="资产名称" min-width="180">
          <template #default="{ row }">
            <span class="asset-name-cell">{{ safeText(row.asset_name) }}</span>
          </template>
        </el-table-column>
        <el-table-column prop="asset_type" label="资产类型" min-width="140">
          <template #default="{ row }">
            <span class="asset-type-badge">{{ safeText(row.asset_type) }}</span>
          </template>
        </el-table-column>
        <el-table-column prop="asset_description" label="资产描述" min-width="220" show-overflow-tooltip>
          <template #default="{ row }">
            {{ safeText(row.asset_description) }}
          </template>
        </el-table-column>
        <el-table-column prop="sensitivity_level" label="敏感等级" width="110" align="center">
          <template #default="{ row }">
            <span :class="['sensitivity-pill', `sensitivity-${row.sensitivity_level}`]">
              {{ row.sensitivity_level }}
            </span>
          </template>
        </el-table-column>
        <el-table-column prop="created_at" label="创建时间" min-width="180">
          <template #default="{ row }">
            <span class="time-cell">{{ formatTime(row.created_at) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="240" fixed="right" align="center">
          <template #default="{ row }">
            <el-button link class="action-storage" @click="openStorageDialog(row)">
              <el-icon><Folder /></el-icon>数据
            </el-button>
            <el-button v-if="!isAuditor" link class="action-edit" @click="openEditDialog(row)">编辑</el-button>
            <el-button v-if="!isAuditor" link class="action-delete" @click="handleDelete(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
    </div>

    <el-dialog :title="isEdit ? '编辑资产' : '新增资产'" v-model="dialogVisible" width="520px" class="asset-dialog" :close-on-click-modal="false">
      <el-form ref="formRef" :model="formModel" :rules="formRules" label-width="90px">
        <el-form-item label="资产名称" prop="asset_name">
          <el-input v-model="formModel.asset_name" placeholder="请输入资产名称" />
        </el-form-item>
        <el-form-item label="资产类型" prop="asset_type">
          <el-select v-model="formModel.asset_type" placeholder="请选择资产类型" class="full-width">
            <el-option label="个人信息数据" value="个人信息数据" />
            <el-option label="经营管理数据" value="经营管理数据" />
            <el-option label="技术研发数据" value="技术研发数据" />
            <el-option label="系统运维数据" value="系统运维数据" />
          </el-select>
        </el-form-item>
        <el-form-item label="敏感等级" prop="sensitivity_level">
          <el-select v-model="formModel.sensitivity_level" placeholder="请选择敏感等级" class="full-width">
            <el-option label="L1" value="L1" />
            <el-option label="L2" value="L2" />
            <el-option label="L3" value="L3" />
            <el-option label="L4" value="L4" />
          </el-select>
        </el-form-item>
        <el-form-item label="敏感标记" prop="is_sensitive">
          <el-switch v-model="formModel.is_sensitive" />
        </el-form-item>
        <el-form-item label="资产描述" prop="asset_description">
          <el-input v-model="formModel.asset_description" type="textarea" :rows="3" placeholder="请输入资产描述或关键字段" />
        </el-form-item>
      </el-form>

      <el-divider content-position="left">存储数据（可选）</el-divider>

      <el-tabs v-model="storageTab" type="card" class="storage-tabs">
        <el-tab-pane label="上传文件" name="file">
          <el-upload
            ref="dialogUploadRef"
            :auto-upload="false"
            :limit="5"
            :on-change="handleDialogFileChange"
            :on-remove="handleDialogFileRemove"
            accept=".xlsx,.xls,.docx,.doc"
            drag
            multiple
          >
            <el-icon class="el-icon--upload"><UploadFilled /></el-icon>
            <div class="el-upload__text">拖拽文件到此处或<em>点击上传</em></div>
            <template #tip>
              <div class="el-upload__tip">支持 .xlsx / .xls / .docx / .doc，单文件最大 50MB</div>
            </template>
          </el-upload>
        </el-tab-pane>
        <el-tab-pane label="数据库表" name="database">
          <el-form label-width="90px" size="small">
            <el-form-item label="表名称">
              <el-input v-model="dialogDbTable.tableName" placeholder="如：user_info" />
            </el-form-item>
            <el-form-item label="数据库主机">
              <el-input v-model="dialogDbTable.host" placeholder="如：localhost" />
            </el-form-item>
            <el-form-item label="端口">
              <el-input-number v-model="dialogDbTable.port" :min="1" :max="65535" style="width: 100%" />
            </el-form-item>
            <el-form-item label="数据库名">
              <el-input v-model="dialogDbTable.database" placeholder="如：db_security" />
            </el-form-item>
            <el-form-item label="表结构">
              <el-input v-model="dialogDbTable.tableSchema" type="textarea" :rows="3" placeholder="CREATE TABLE 语句或字段描述" />
            </el-form-item>
            <el-form-item label="字段列表">
              <div class="column-editor">
                <div v-for="(col, idx) in dialogDbTable.columns" :key="idx" class="column-row">
                  <el-input v-model="col.name" placeholder="字段名" size="small" style="width: 120px" />
                  <el-input v-model="col.type" placeholder="类型" size="small" style="width: 90px" />
                  <el-input v-model="col.comment" placeholder="注释" size="small" style="flex: 1" />
                  <el-button link type="danger" size="small" @click="dialogDbTable.columns.splice(idx, 1)">
                    <el-icon><Delete /></el-icon>
                  </el-button>
                </div>
                <el-button size="small" @click="dialogDbTable.columns.push({ name: '', type: '', comment: '' })">
                  <el-icon><Plus /></el-icon>添加字段
                </el-button>
              </div>
            </el-form-item>
            <el-form-item label="描述">
              <el-input v-model="dialogDbTable.description" type="textarea" :rows="2" placeholder="表用途说明" />
            </el-form-item>
          </el-form>
        </el-tab-pane>
      </el-tabs>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="submitLoading" @click="handleSubmit">
          {{ submitButtonText }}
        </el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="storageVisible" :title="`存储数据 - ${storageAssetName}`" width="700px" :close-on-click-modal="false">
      <div v-if="storageFiles.length === 0" class="storage-empty">
        <el-empty description="该资产暂无关联的存储数据" />
      </div>
      <el-table v-else :data="storageFiles" stripe>
        <el-table-column label="类型" width="90" align="center">
          <template #default="{ row }">
            <el-tag :type="fileTypeTag(row.file_type)" size="small">
              {{ fileTypeLabel(row.file_type) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="file_name" label="名称" min-width="160" show-overflow-tooltip />
        <el-table-column prop="original_name" label="原始文件名" min-width="160" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.original_name || '-' }}
          </template>
        </el-table-column>
        <el-table-column label="大小" width="90" align="center">
          <template #default="{ row }">
            {{ row.file_size ? formatFileSize(row.file_size) : '-' }}
          </template>
        </el-table-column>
        <el-table-column prop="creator_name" label="上传者" width="90" align="center" />
        <el-table-column label="操作" width="160" align="center">
          <template #default="{ row }">
            <el-button link type="primary" size="small" @click="handleViewStorageFile(row)">详情</el-button>
            <el-button
              v-if="row.file_type !== 'database_table' && row.file_path"
              link
              type="success"
              size="small"
              @click="handleDownloadStorageFile(row)"
            >下载</el-button>
            <el-button v-if="isAdmin" link type="danger" size="small" @click="handleDeleteStorageFile(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
      <template #footer>
        <el-button @click="storageVisible = false">关闭</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="storageDetailVisible" :title="storageDetail?.file_name || '文件详情'" width="600px">
      <template v-if="storageDetail">
        <el-descriptions :column="2" border>
          <el-descriptions-item label="名称">{{ storageDetail.file_name }}</el-descriptions-item>
          <el-descriptions-item label="类型">
            <el-tag :type="fileTypeTag(storageDetail.file_type)" size="small">
              {{ fileTypeLabel(storageDetail.file_type) }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="原始文件名">{{ storageDetail.original_name || '-' }}</el-descriptions-item>
          <el-descriptions-item label="大小">{{ storageDetail.file_size ? formatFileSize(storageDetail.file_size) : '-' }}</el-descriptions-item>
          <el-descriptions-item label="上传者">{{ storageDetail.creator_name || '-' }}</el-descriptions-item>
          <el-descriptions-item label="创建时间">{{ formatTime(storageDetail.created_at) }}</el-descriptions-item>
        </el-descriptions>
        <div v-if="storageDetail.file_type === 'database_table' && parsedStorageConfig" class="db-detail">
          <h4>数据库表配置</h4>
          <el-descriptions :column="2" border size="small">
            <el-descriptions-item label="主机">{{ parsedStorageConfig.host || '-' }}</el-descriptions-item>
            <el-descriptions-item label="端口">{{ parsedStorageConfig.port || '-' }}</el-descriptions-item>
            <el-descriptions-item label="数据库">{{ parsedStorageConfig.database || '-' }}</el-descriptions-item>
            <el-descriptions-item label="描述">{{ parsedStorageConfig.description || '-' }}</el-descriptions-item>
          </el-descriptions>
          <div v-if="parsedStorageConfig.tableSchema" class="schema-block">
            <h4>表结构</h4>
            <pre>{{ parsedStorageConfig.tableSchema }}</pre>
          </div>
          <div v-if="parsedStorageConfig.columns && parsedStorageConfig.columns.length > 0">
            <h4>字段列表</h4>
            <el-table :data="parsedStorageConfig.columns" size="small" border>
              <el-table-column prop="name" label="字段名" />
              <el-table-column prop="type" label="类型" />
              <el-table-column prop="comment" label="注释" />
            </el-table>
          </div>
        </div>
      </template>
      <template #footer>
        <el-button @click="storageDetailVisible = false">关闭</el-button>
        <el-button
          v-if="storageDetail && storageDetail.file_type !== 'database_table' && storageDetail.file_path"
          type="primary"
          @click="handleDownloadStorageFile(storageDetail)"
        >下载文件</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="approvalDialogVisible" title="资产修改审批管理" width="750px" :close-on-click-modal="false">
      <el-table :data="approvals" v-loading="approvalLoading" stripe>
        <el-table-column prop="asset_name" label="资产名称" min-width="120" />
        <el-table-column prop="requester_name" label="申请人" width="100" />
        <el-table-column label="修改内容" min-width="200">
          <template #default="{ row }">
            <div class="approval-changes">
              <template v-if="row.original_data && row.proposed_data">
                <div v-for="(val, key) in row.proposed_data" :key="key" class="change-item">
                  <template v-if="row.original_data[key] !== val">
                    <span class="change-key">{{ fieldLabel(key) }}：</span>
                    <span class="change-old">{{ formatFieldValue(key, row.original_data[key]) }}</span>
                    <span class="change-arrow">→</span>
                    <span class="change-new">{{ formatFieldValue(key, val) }}</span>
                  </template>
                </div>
              </template>
            </div>
          </template>
        </el-table-column>
        <el-table-column prop="created_at" label="申请时间" width="160">
          <template #default="{ row }">{{ formatTime(row.created_at) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="180" fixed="right">
          <template #default="{ row }">
            <el-button link type="success" size="small" @click="approveRequest(row)">通过</el-button>
            <el-button link type="danger" size="small" @click="rejectRequest(row)">拒绝</el-button>
          </template>
        </el-table-column>
      </el-table>
      <el-empty v-if="!approvalLoading && approvals.length === 0" description="暂无待审批的修改申请" />
    </el-dialog>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Folder, UploadFilled, Delete, Plus } from '@element-plus/icons-vue'
import * as XLSX from 'xlsx'
import request from '@/utils/request'
import { useUserStore } from '@/stores/user'
import { sanitizeText } from '@/utils/sanitize'

const loading = ref(false)
const submitLoading = ref(false)
const keyword = ref('')
const assets = ref([])
const displayAssets = ref([])
const dialogVisible = ref(false)
const isEdit = ref(false)
const editingId = ref(null)
const formRef = ref()
const formModel = reactive({
  asset_name: '',
  asset_type: '',
  sensitivity_level: 'L1',
  is_sensitive: false,
  asset_description: ''
})
const userStore = useUserStore()
// 从登录态读取当前角色，控制页面按钮可见性
const currentRole = computed(() => userStore.role || '')
const isAuditor = computed(() => currentRole.value === 'auditor')
const isAdmin = computed(() => currentRole.value === 'admin')
const isStaff = computed(() => currentRole.value === 'staff')

function maskAssetName(name) {
  if (!name || name.length <= 4) return name
  return name.slice(0, 2) + '***' + name.slice(-2)
}

function applyMaskToAssets(list) {
  return list.map(asset => {
    const masked = { ...asset }
    if (currentRole.value !== 'admin') {
      if (asset.sensitivity_level === 'L4') {
        masked.asset_name = maskAssetName(asset.asset_name)
      }
      if (asset.sensitivity_level === 'L3' || asset.sensitivity_level === 'L4') {
        masked.asset_description = '无权限查看'
      }
    }
    return masked
  })
}

const submitButtonText = computed(() => {
  if (!isEdit.value) return '确认新增'
  if (isStaff.value) return '提交审批'
  return '保存修改'
})
const formRules = {
  asset_name: [{ required: true, message: '请输入资产名称', trigger: 'blur' }],
  asset_type: [{ required: true, message: '请选择资产类型', trigger: 'change' }],
  sensitivity_level: [{ required: true, message: '请选择敏感等级', trigger: 'change' }]
}

const storageTab = ref('file')
const dialogUploadRef = ref(null)
const dialogFiles = ref([])

const dialogDbTable = reactive({
  tableName: '',
  host: 'localhost',
  port: 3306,
  database: '',
  tableSchema: '',
  columns: [],
  description: ''
})

const storageVisible = ref(false)
const storageAssetName = ref('')
const storageAssetId = ref(null)
const storageFiles = ref([])

const storageDetailVisible = ref(false)
const storageDetail = ref(null)

const approvalDialogVisible = ref(false)
const approvalLoading = ref(false)
const approvals = ref([])
const pendingCount = ref(0)

const parsedStorageConfig = computed(() => {
  if (!storageDetail.value?.table_config) return null
  if (typeof storageDetail.value.table_config === 'string') {
    try { return JSON.parse(storageDetail.value.table_config) } catch { return null }
  }
  return storageDetail.value.table_config
})

const headerCellClass = () => 'custom-header-cell'

const formatTime = (value) => {
  if (!value) return '-'
  return new Date(value).toLocaleString()
}
const safeText = (value) => sanitizeText(value)

const fileTypeTag = (type) => {
  const map = { excel: 'success', word: '', database_table: 'warning' }
  return map[type] || 'info'
}
const fileTypeLabel = (type) => {
  const map = { excel: 'Excel', word: 'Word', database_table: '数据库表' }
  return map[type] || type
}
const formatFileSize = (bytes) => {
  if (!bytes || bytes === 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  let i = 0
  let size = bytes
  while (size >= 1024 && i < units.length - 1) { size /= 1024; i++ }
  return size.toFixed(1) + ' ' + units[i]
}

const handleExport = () => {
  if (!displayAssets.value || displayAssets.value.length === 0) {
    ElMessage.warning('当前没有可导出的数据')
    return
  }

  const exportData = displayAssets.value.map((item) => ({
    '资产ID': item.id,
    '资产名称': item.asset_name,
    '资产类型': item.asset_type,
    '资产描述': item.asset_description,
    '敏感等级': item.sensitivity_level,
    '创建时间': formatTime(item.created_at)
  }))

  const worksheet = XLSX.utils.json_to_sheet(exportData)
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, worksheet, '数据资产台账')

  const today = new Date().toISOString().slice(0, 10).replace(/-/g, '')
  const filename = `数据资产台账_${today}.xlsx`
  XLSX.writeFile(workbook, filename)
}

const fetchAssets = async () => {
  try {
    loading.value = true
    const { data } = await request.get('/api/assets', {
      params: {
        keyword: keyword.value
      }
    })
    assets.value = data.data || []
    displayAssets.value = applyMaskToAssets(assets.value)
  } catch (error) {
    ElMessage.error(error.response?.data?.message || '获取资产列表失败')
  } finally {
    loading.value = false
  }
}

const resetForm = () => {
  formModel.asset_name = ''
  formModel.asset_type = ''
  formModel.sensitivity_level = 'L1'
  formModel.is_sensitive = false
  formModel.asset_description = ''
  editingId.value = null
  dialogFiles.value = []
  storageTab.value = 'file'
  Object.assign(dialogDbTable, {
    tableName: '', host: 'localhost', port: 3306,
    database: '', tableSchema: '', columns: [], description: ''
  })
}

const openCreateDialog = () => {
  isEdit.value = false
  resetForm()
  dialogVisible.value = true
}

const handleDialogFileChange = (file) => {
  dialogFiles.value.push(file.raw)
}

const handleDialogFileRemove = (file) => {
  const idx = dialogFiles.value.indexOf(file.raw)
  if (idx > -1) dialogFiles.value.splice(idx, 1)
}

const openEditDialog = (row) => {
  const original = assets.value.find(a => a.id === row.id) || row
  isEdit.value = true
  editingId.value = original.id
  formModel.asset_name = original.asset_name
  formModel.asset_type = original.asset_type
  formModel.sensitivity_level = original.sensitivity_level
  formModel.is_sensitive = Boolean(original.is_sensitive)
  formModel.asset_description = original.asset_description || ''
  dialogVisible.value = true
}

const handleSubmit = async () => {
  if (!formRef.value) return
  try {
    const valid = await formRef.value.validate()
    if (!valid) return
    submitLoading.value = true

    const payload = {
      asset_name: sanitizeText(formModel.asset_name),
      asset_type: sanitizeText(formModel.asset_type),
      sensitivity_level: formModel.sensitivity_level,
      is_sensitive: formModel.is_sensitive,
      asset_description: sanitizeText(formModel.asset_description)
    }

    let assetId = editingId.value

    if (isEdit.value) {
      await request.put(`/api/assets/${editingId.value}`, payload)
      ElMessage.success(isStaff.value ? '修改申请已提交，请等待管理员审核' : '资产更新成功')
    } else {
      const { data } = await request.post('/api/assets', payload)
      assetId = data.assetId
      ElMessage.success('资产新增成功')
    }

    if (assetId) {
      await uploadStorageData(assetId)
    }

    dialogVisible.value = false
    await fetchAssets()
  } catch (error) {
    ElMessage.error(error.response?.data?.message || '提交失败，请稍后重试')
  } finally {
    submitLoading.value = false
  }
}

const uploadStorageData = async (assetId) => {
  const uploadPromises = []

  for (const file of dialogFiles.value) {
    const formData = new FormData()
    formData.append('file', file)
    formData.append('assetId', assetId)
    uploadPromises.push(
      request.post('/api/storage/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      })
    )
  }

  if (dialogDbTable.tableName) {
    uploadPromises.push(
      request.post('/api/storage/database-table', {
        assetId,
        tableName: dialogDbTable.tableName,
        host: dialogDbTable.host,
        port: dialogDbTable.port,
        database: dialogDbTable.database,
        tableSchema: dialogDbTable.tableSchema,
        columns: dialogDbTable.columns.filter(c => c.name),
        description: dialogDbTable.description
      })
    )
  }

  if (uploadPromises.length > 0) {
    try {
      await Promise.all(uploadPromises)
    } catch (e) {
      console.error('存储数据上传失败:', e)
    }
  }
}

const handleDelete = async (row) => {
  try {
    await ElMessageBox.confirm(`确认删除资产「${row.asset_name}」吗？`, '提示', {
      type: 'warning'
    })
    await request.delete(`/api/assets/${row.id}`)
    ElMessage.success('资产删除成功')
    await fetchAssets()
  } catch (error) {
    if (error !== 'cancel') {
      ElMessage.error(error.response?.data?.message || '删除失败，请稍后重试')
    }
  }
}

const openStorageDialog = async (row) => {
  storageAssetName.value = row.asset_name
  storageAssetId.value = row.id
  storageVisible.value = true
  try {
    const { data } = await request.get(`/api/storage/files/by-asset/${row.id}`)
    storageFiles.value = data.data || []
  } catch (error) {
    storageFiles.value = []
    console.error('获取存储文件失败:', error)
  }
}

const handleViewStorageFile = async (row) => {
  try {
    const { data } = await request.get(`/api/storage/files/${row.id}`)
    storageDetail.value = data.data
    storageDetailVisible.value = true
  } catch (error) {
    ElMessage.error(error.response?.data?.error || '获取文件详情失败')
  }
}

const handleDownloadStorageFile = (row) => {
  const token = userStore.token
  const xhr = new XMLHttpRequest()
  xhr.open('GET', `/api/storage/files/${row.id}/download`, true)
  xhr.setRequestHeader('Authorization', `Bearer ${token}`)
  xhr.responseType = 'blob'
  xhr.onload = () => {
    if (xhr.status === 200) {
      const blob = xhr.response
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = row.original_name || row.file_name
      a.click()
      URL.revokeObjectURL(url)
    } else {
      ElMessage.error('下载失败')
    }
  }
  xhr.send()
}

const handleDeleteStorageFile = async (row) => {
  try {
    await ElMessageBox.confirm(`确定删除「${row.file_name}」吗？`, '确认删除', { type: 'warning' })
    await request.delete(`/api/storage/files/${row.id}`)
    ElMessage.success('文件已删除')
    await openStorageDialog({ id: storageAssetId.value, asset_name: storageAssetName.value })
  } catch (error) {
    if (error !== 'cancel') {
      ElMessage.error(error.response?.data?.error || '删除失败')
    }
  }
}

const fetchPendingCount = async () => {
  try {
    const { data } = await request.get('/api/approvals/pending-count')
    pendingCount.value = data.data.count
  } catch {
    // ignore
  }
}

const openApprovalDialog = async () => {
  approvalDialogVisible.value = true
  await fetchApprovals()
}

const fetchApprovals = async () => {
  try {
    approvalLoading.value = true
    const { data } = await request.get('/api/approvals', { params: { status: 'pending' } })
    approvals.value = data.approvals || []
  } catch (error) {
    ElMessage.error(error.response?.data?.error || '获取审批列表失败')
  } finally {
    approvalLoading.value = false
  }
}

const approveRequest = async (row) => {
  try {
    await ElMessageBox.confirm(`确定通过「${row.asset_name}」的修改申请吗？`, '审批确认', { type: 'info' })
    await request.put(`/api/approvals/${row.id}/approve`)
    ElMessage.success('审批已通过，资产已更新')
    await fetchApprovals()
    await fetchPendingCount()
    await fetchAssets()
  } catch (error) {
    if (error !== 'cancel') {
      ElMessage.error(error.response?.data?.error || '审批操作失败')
    }
  }
}

const rejectRequest = async (row) => {
  try {
    const { value: comment } = await ElMessageBox.prompt('请输入拒绝原因', '审批拒绝', {
      confirmButtonText: '确认拒绝',
      cancelButtonText: '取消',
      inputPlaceholder: '拒绝原因（可选）'
    }).catch(() => ({ value: undefined }))
    if (comment === undefined) return
    await request.put(`/api/approvals/${row.id}/reject`, { comment })
    ElMessage.success('已拒绝该修改申请')
    await fetchApprovals()
    await fetchPendingCount()
  } catch (error) {
    if (error !== 'cancel') {
      ElMessage.error(error.response?.data?.error || '审批操作失败')
    }
  }
}

const fieldLabel = (key) => {
  const map = {
    asset_name: '资产名称',
    asset_type: '资产类型',
    sensitivity_level: '敏感等级',
    asset_description: '资产描述',
    is_sensitive: '是否敏感'
  }
  return map[key] || key
}

const formatFieldValue = (key, val) => {
  if (key === 'is_sensitive') return val ? '是' : '否'
  if (key === 'sensitivity_level') {
    const map = { L1: 'L1-公开', L2: 'L2-内部', L3: 'L3-机密', L4: 'L4-绝密' }
    return map[val] || val
  }
  if (key === 'asset_type') {
    const map = { database: '数据库', file: '文件', api: 'API', other: '其他' }
    return map[val] || val
  }
  return val || '-'
}

onMounted(() => {
  fetchAssets()
  if (isAdmin.value) {
    fetchPendingCount()
  }
})
</script>

<style scoped>
.data-assets-page {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.page-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
}

.page-header-left {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.page-title {
  margin: 0;
  font-size: 22px;
  font-weight: 700;
  color: #0f172a;
  letter-spacing: -0.3px;
}

.page-subtitle {
  margin: 0;
  font-size: 13px;
  color: #94a3b8;
}

.page-header-right {
  display: flex;
  align-items: center;
}

.asset-count {
  font-size: 13px;
  color: #64748b;
  background: #fff;
  padding: 6px 14px;
  border-radius: 20px;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.06);
}

.asset-count strong {
  color: #0f172a;
  font-weight: 700;
}

.content-card {
  background: #fff;
  border-radius: 12px;
  padding: 24px;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.04), 0 4px 12px rgba(0, 0, 0, 0.04);
}

.toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
  margin-bottom: 20px;
}

.left-actions {
  display: flex;
  gap: 10px;
  align-items: center;
}

.right-actions {
  display: flex;
  align-items: center;
}

.btn-create {
  background: linear-gradient(135deg, #10b981, #059669) !important;
  border: none !important;
  color: #fff !important;
  font-weight: 600 !important;
  padding: 9px 20px !important;
  border-radius: 8px !important;
  font-size: 14px !important;
  transition: all 0.25s ease !important;
  box-shadow: 0 2px 8px rgba(16, 185, 129, 0.3) !important;
}

.btn-create:hover {
  background: linear-gradient(135deg, #059669, #047857) !important;
  box-shadow: 0 4px 16px rgba(16, 185, 129, 0.4) !important;
  transform: translateY(-1px);
}

.btn-create:active {
  transform: translateY(0);
}

.btn-export {
  background: #fff !important;
  border: 1px solid #e2e8f0 !important;
  color: #475569 !important;
  font-weight: 500 !important;
  padding: 9px 18px !important;
  border-radius: 8px !important;
  font-size: 14px !important;
  transition: all 0.25s ease !important;
}

.btn-export:hover {
  border-color: #cbd5e1 !important;
  background: #f8fafc !important;
  color: #0f172a !important;
}

.btn-approval {
  background: #fff !important;
  border: 1px solid #e2e8f0 !important;
  color: #475569 !important;
  font-weight: 500 !important;
  padding: 9px 18px !important;
  border-radius: 8px !important;
  font-size: 14px !important;
  transition: all 0.25s ease !important;
  position: relative;
}

.btn-approval:hover {
  border-color: #3b82f6 !important;
  background: #eff6ff !important;
  color: #2563eb !important;
}

.approval-badge {
  margin-left: 6px;
}

.approval-changes {
  font-size: 12px;
  line-height: 1.8;
}

.change-item {
  white-space: nowrap;
}

.change-key {
  color: #64748b;
}

.change-old {
  color: #ef4444;
  text-decoration: line-through;
}

.change-arrow {
  color: #94a3b8;
  margin: 0 4px;
}

.change-new {
  color: #22c55e;
  font-weight: 500;
}

.btn-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  margin-right: 4px;
  font-size: 14px;
  font-weight: 700;
}

.search-input {
  width: 300px;
}

.search-input :deep(.el-input__wrapper) {
  border-radius: 8px;
  box-shadow: 0 0 0 1px #e2e8f0;
  transition: all 0.25s ease;
}

.search-input :deep(.el-input__wrapper:hover) {
  box-shadow: 0 0 0 1px #cbd5e1;
}

.search-input :deep(.el-input__wrapper.is-focus) {
  box-shadow: 0 0 0 2px rgba(16, 185, 129, 0.25);
}

.search-icon {
  font-size: 14px;
  opacity: 0.5;
}

.asset-table {
  width: 100%;
  border-radius: 8px;
  overflow: hidden;
}

.asset-table :deep(.custom-header-cell) {
  background: #f8fafc !important;
  color: #475569 !important;
  font-weight: 600 !important;
  font-size: 12px !important;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  padding: 14px 0 !important;
  border-bottom: 2px solid #e2e8f0 !important;
}

.asset-table :deep(.el-table__header th) {
  background: #f8fafc !important;
}

.asset-table :deep(.el-table__body tr) {
  transition: background 0.15s ease;
}

.asset-table :deep(.el-table__body tr:hover > td) {
  background: #f8fafc !important;
}

.asset-table :deep(.el-table__body td) {
  padding: 16px 0 !important;
  border-bottom: 1px solid #f1f5f9 !important;
  color: #334155;
  font-size: 14px;
}

.asset-table :deep(.el-table__row:last-child td) {
  border-bottom: none !important;
}

.asset-table :deep(.el-table__inner-wrapper::before) {
  display: none;
}

.asset-name-cell {
  font-weight: 600;
  color: #0f172a;
}

.asset-type-badge {
  display: inline-block;
  padding: 3px 10px;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 500;
  background: #eff6ff;
  color: #3b82f6;
}

.time-cell {
  color: #94a3b8;
  font-size: 13px;
}

.sensitivity-pill {
  display: inline-block;
  padding: 4px 14px;
  border-radius: 20px;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.3px;
  line-height: 1.4;
}

.sensitivity-L1 {
  background: #ecfdf5;
  color: #059669;
  border: 1px solid #a7f3d0;
}

.sensitivity-L2 {
  background: #fff7ed;
  color: #ea580c;
  border: 1px solid #fed7aa;
}

.sensitivity-L3 {
  background: #fffbeb;
  color: #d97706;
  border: 1px solid #fde68a;
}

.sensitivity-L4 {
  background: #fef2f2;
  color: #dc2626;
  border: 1px solid #fecaca;
  animation: pulse-red 2s ease-in-out infinite;
}

@keyframes pulse-red {
  0%, 100% {
    box-shadow: 0 0 0 0 rgba(220, 38, 38, 0.25);
  }
  50% {
    box-shadow: 0 0 0 4px rgba(220, 38, 38, 0.08);
  }
}

.action-storage {
  color: #8b5cf6 !important;
  font-weight: 500 !important;
}

.action-storage:hover {
  color: #7c3aed !important;
}

.action-edit {
  color: #3b82f6 !important;
  font-weight: 500 !important;
  font-size: 13px !important;
  padding: 4px 8px !important;
  border-radius: 6px !important;
  transition: all 0.2s ease !important;
}

.action-edit:hover {
  background: #eff6ff !important;
  color: #2563eb !important;
}

.action-delete {
  color: #ef4444 !important;
  font-weight: 500 !important;
  font-size: 13px !important;
  padding: 4px 8px !important;
  border-radius: 6px !important;
  transition: all 0.2s ease !important;
}

.action-delete:hover {
  background: #fef2f2 !important;
  color: #dc2626 !important;
}

.full-width {
  width: 100%;
}

.asset-dialog :deep(.el-dialog__header) {
  border-bottom: 1px solid #f1f5f9;
  padding: 20px 24px;
}

.asset-dialog :deep(.el-dialog__title) {
  font-weight: 700;
  font-size: 17px;
  color: #0f172a;
}

.asset-dialog :deep(.el-dialog__body) {
  padding: 24px;
}

.asset-dialog :deep(.el-dialog__footer) {
  border-top: 1px solid #f1f5f9;
  padding: 16px 24px;
}

.storage-tabs {
  margin-top: 0;
}

.storage-tabs :deep(.el-tabs__header) {
  margin-bottom: 12px;
}

.column-editor {
  width: 100%;
}

.column-row {
  display: flex;
  gap: 6px;
  align-items: center;
  margin-bottom: 6px;
}

.storage-empty {
  padding: 20px 0;
}

.db-detail {
  margin-top: 16px;
}

.db-detail h4 {
  font-size: 14px;
  font-weight: 600;
  color: #1e293b;
  margin: 12px 0 8px;
}

.schema-block {
  margin-top: 12px;
}

.schema-block pre {
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 6px;
  padding: 12px;
  font-size: 13px;
  overflow-x: auto;
  white-space: pre-wrap;
  word-break: break-all;
}
</style>
