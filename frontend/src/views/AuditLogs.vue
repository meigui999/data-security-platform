<template>
  <div class="audit-logs-page">
    <el-card>
      <div class="toolbar">
        <el-select v-model="selectedActionType" placeholder="按操作类型筛选" clearable class="action-select">
          <el-option label="新增" value="新增" />
          <el-option label="修改" value="修改" />
          <el-option label="删除" value="删除" />
        </el-select>
        <el-button type="primary" @click="fetchAuditLogs">搜索</el-button>
      </div>

      <el-table :data="logs" border stripe v-loading="loading">
        <el-table-column prop="id" label="日志ID" width="90" />
        <el-table-column prop="operator_name" label="操作人" min-width="120">
          <template #default="{ row }">
            {{ safeText(row.operator_name || `用户#${row.operator_id}`) }}
          </template>
        </el-table-column>
        <el-table-column prop="action_type" label="操作类型" width="120">
          <template #default="{ row }">
            <el-tag :type="actionTagType(row.action_type)">{{ safeText(row.action_type) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="asset_name" label="目标资产名称" min-width="180">
          <template #default="{ row }">
            {{ safeText(row.asset_name || `资产#${row.target_asset_id || '-'}`) }}
          </template>
        </el-table-column>
        <el-table-column prop="request_ip" label="请求IP" min-width="140" />
        <el-table-column prop="operated_at" label="操作时间" min-width="180">
          <template #default="{ row }">
            {{ formatTime(row.operated_at) }}
          </template>
        </el-table-column>
      </el-table>
    </el-card>
  </div>
</template>

<script setup>
import { onMounted, ref } from 'vue'
import { ElMessage } from 'element-plus'
import request from '@/utils/request'
import { sanitizeText } from '@/utils/sanitize'

const loading = ref(false)
const logs = ref([])
const selectedActionType = ref('')

const formatTime = (value) => {
  if (!value) return '-'
  return new Date(value).toLocaleString()
}
const safeText = (value) => sanitizeText(value)
const actionTagType = (actionType) => {
  if (actionType === '新增') return 'success'
  if (actionType === '删除') return 'danger'
  if (actionType === '修改') return 'warning'
  return 'info'
}

const fetchAuditLogs = async () => {
  try {
    loading.value = true
    const params = {
      actionType: selectedActionType.value || undefined
    }
    const { data } = await request.get('/api/audit/logs', { params })
    logs.value = data.data || []
  } catch (error) {
    ElMessage.error(error.response?.data?.message || '获取审计日志失败')
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  fetchAuditLogs()
})
</script>

<style scoped>
.toolbar {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 16px;
}

.action-select {
  width: 220px;
}
</style>
