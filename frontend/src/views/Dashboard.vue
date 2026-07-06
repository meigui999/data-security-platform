<template>
  <div class="dashboard">
    <el-card>
      <template #header>
        <div class="header-content">
          <h2>工作台</h2>
          <p>当前角色：{{ userRole || 'staff' }}</p>
        </div>
      </template>
      
      <div class="welcome-section">
        <el-result
          icon="success"
          title="欢迎回来"
          :sub-title="`${userName}，欢迎使用数据安全平台`"
        >
          <template #extra>
            <el-button type="primary" @click="goToAssets">
              开始管理数据资产
            </el-button>
          </template>
        </el-result>
      </div>

      <el-row :gutter="16" class="metrics-row">
        <el-col :xs="24" :sm="8">
          <el-card shadow="hover" class="metric-card">
            <div class="metric-body">
              <div class="metric-icon metric-icon-blue">
                <el-icon :size="20"><DataBoard /></el-icon>
              </div>
              <div>
                <div class="metric-title">受保护资产总数</div>
                <div class="metric-value">{{ metrics.protectedAssets }}</div>
              </div>
            </div>
          </el-card>
        </el-col>
        <el-col :xs="24" :sm="8">
          <el-card shadow="hover" class="metric-card">
            <div class="metric-body">
              <div class="metric-icon metric-icon-green">
                <el-icon :size="20"><UserFilled /></el-icon>
              </div>
              <div>
                <div class="metric-title">系统活跃用户</div>
                <div class="metric-value">{{ metrics.activeUsers }}</div>
              </div>
            </div>
          </el-card>
        </el-col>
        <el-col :xs="24" :sm="8">
          <el-card shadow="hover" class="metric-card">
            <div class="metric-body">
              <div class="metric-icon metric-icon-orange">
                <el-icon :size="20"><Document /></el-icon>
              </div>
              <div>
                <div class="metric-title">今日产生日志</div>
                <div class="metric-value">{{ metrics.todayLogs }}</div>
              </div>
            </div>
          </el-card>
        </el-col>
      </el-row>
    </el-card>

    <el-card v-if="isAdmin" class="alert-card">
      <template #header>
        <div class="alert-header">
          <span>风险预警中心</span>
          <el-button text type="primary" :loading="loadingAlerts" @click="fetchAlerts">刷新</el-button>
        </div>
      </template>
      <div v-if="alerts.length === 0" class="empty-alert">当前没有未处理预警</div>
      <div v-else class="alert-list">
        <div v-for="alert in alerts" :key="alert.id" :class="['alert-item', alert.risk_level === 'critical' ? 'critical-item' : '']">
          <div class="alert-top">
            <el-tag :type="riskTagType(alert.risk_level)">{{ alert.risk_level }}</el-tag>
            <span class="alert-user">{{ alert.user_name || `用户#${alert.user_id}` }}</span>
            <span class="alert-time">{{ formatTime(alert.created_at) }}</span>
          </div>
          <div :class="['alert-reason', alert.risk_level === 'critical' ? 'critical-reason' : '']">
            {{ alert.trigger_reason }}
          </div>
          <div class="alert-action">
            <el-button size="small" type="success" @click="resolveAlert(alert.id)">标记已处理</el-button>
          </div>
        </div>
      </div>
    </el-card>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { DataBoard, Document, UserFilled } from '@element-plus/icons-vue'
import { useRouter } from 'vue-router'
import { useUserStore } from '@/stores/user'
import request from '@/utils/request'

const userStore = useUserStore()
const router = useRouter()
const loadingAlerts = ref(false)
const alerts = ref([])
const metrics = ref({
  protectedAssets: 128,
  activeUsers: 36,
  todayLogs: 942
})
let timerId = null

const userName = computed(() => {
  return userStore.user?.username || '用户'
})
const userRole = computed(() => userStore.role)
const isAdmin = computed(() => userRole.value === 'admin')

const goToAssets = () => {
  router.push('/assets')
}

const formatTime = (value) => {
  if (!value) return '-'
  return new Date(value).toLocaleString()
}

const riskTagType = (riskLevel) => {
  if (riskLevel === 'critical') return 'danger'
  if (riskLevel === 'high') return 'warning'
  if (riskLevel === 'medium') return ''
  return 'info'
}

const fetchAlerts = async () => {
  if (!isAdmin.value) return
  try {
    loadingAlerts.value = true
    const { data } = await request.get('/api/audit/risks', { params: { status: 'unhandled' } })
    alerts.value = data.data || []
  } catch (error) {
    ElMessage.error(error.response?.data?.message || '获取风险预警失败')
  } finally {
    loadingAlerts.value = false
  }
}

const resolveAlert = async (id) => {
  try {
    await request.put(`/api/audit/risks/${id}/handle`, { status: 'resolved' })
    ElMessage.success('预警已处理')
    await fetchAlerts()
  } catch (error) {
    ElMessage.error(error.response?.data?.message || '处理预警失败')
  }
}

onMounted(() => {
  if (!isAdmin.value) return
  fetchAlerts()
  timerId = window.setInterval(fetchAlerts, 10000)
})

onBeforeUnmount(() => {
  if (timerId) {
    window.clearInterval(timerId)
  }
})
</script>

<style scoped>
.dashboard {
  padding: 20px;
  display: grid;
  gap: 16px;
}

.header-content h2 {
  margin: 0;
  color: #303133;
}

.header-content p {
  margin: 8px 0 0;
  color: #909399;
}

.welcome-section {
  padding: 20px 0 30px;
  text-align: center;
}

.metrics-row {
  margin-top: 4px;
}

.metric-card {
  border-radius: 10px;
}

.metric-body {
  display: flex;
  align-items: center;
  gap: 12px;
}

.metric-icon {
  width: 44px;
  height: 44px;
  border-radius: 10px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.metric-icon-blue {
  color: #409eff;
  background: rgba(64, 158, 255, 0.12);
}

.metric-icon-green {
  color: #67c23a;
  background: rgba(103, 194, 58, 0.12);
}

.metric-icon-orange {
  color: #e6a23c;
  background: rgba(230, 162, 60, 0.12);
}

.metric-title {
  color: #909399;
  font-size: 13px;
}

.metric-value {
  margin-top: 4px;
  color: #303133;
  font-size: 22px;
  font-weight: 700;
}

.alert-card {
  border: 1px solid #f0f2f5;
}

.alert-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-weight: 600;
}

.empty-alert {
  color: #909399;
}

.alert-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.alert-item {
  border: 1px solid #ebeef5;
  border-radius: 8px;
  padding: 12px;
}

.critical-item {
  border-color: #f56c6c;
  box-shadow: 0 0 0 1px rgba(245, 108, 108, 0.3);
}

.alert-top {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 8px;
}

.alert-user {
  color: #303133;
  font-weight: 500;
}

.alert-time {
  margin-left: auto;
  color: #909399;
  font-size: 12px;
}

.alert-reason {
  color: #606266;
  line-height: 1.6;
}

.critical-reason {
  color: #f56c6c;
  white-space: nowrap;
  overflow: hidden;
  animation: critical-marquee 4s linear infinite, critical-flash 1s ease-in-out infinite;
}

.alert-action {
  margin-top: 10px;
}

@keyframes critical-marquee {
  0% {
    transform: translateX(100%);
  }
  100% {
    transform: translateX(-100%);
  }
}

@keyframes critical-flash {
  0%,
  100% {
    opacity: 1;
  }
  50% {
    opacity: 0.45;
  }
}
</style>
