<template>
  <div class="compliance-page">
    <el-card class="score-card">
      <div class="score-header">
        <h3>系统安全合规评分</h3>
        <el-button type="primary" @click="fetchCompliance">重新检测</el-button>
      </div>
      <el-progress
        :percentage="summary.score"
        :stroke-width="18"
        :status="summary.score >= 80 ? 'success' : summary.score >= 60 ? 'warning' : 'exception'"
      />
      <div class="score-meta">待处理隐患：{{ summary.pendingRiskCount }} 项</div>
    </el-card>

    <el-card>
      <template #header>
        <div class="panel-title">待处理的安全隐患</div>
      </template>
      <el-empty v-if="pendingRisks.length === 0" description="暂无安全隐患" />
      <el-timeline v-else>
        <el-timeline-item
          v-for="(item, index) in pendingRisks"
          :key="`${index}-${item}`"
          type="danger"
          :timestamp="`风险 #${index + 1}`"
        >
          {{ safeText(item) }}
        </el-timeline-item>
      </el-timeline>
    </el-card>

    <el-row :gutter="16" class="stats-row">
      <el-col :span="12">
        <el-card>
          <template #header>
            <div class="panel-title">L4 未加密资产</div>
          </template>
          <div class="stat-number">{{ checks.unencryptedL4Assets.count }}</div>
        </el-card>
      </el-col>
      <el-col :span="12">
        <el-card>
          <template #header>
            <div class="panel-title">普通员工敏感访问记录</div>
          </template>
          <div class="stat-number">{{ checks.staffSensitiveAccessAttempts.count }}</div>
        </el-card>
      </el-col>
    </el-row>
  </div>
</template>

<script setup>
import { onMounted, reactive, ref } from 'vue'
import { ElMessage } from 'element-plus'
import request from '@/utils/request'
import { sanitizeText } from '@/utils/sanitize'

const summary = reactive({
  score: 0,
  pendingRiskCount: 0
})
const checks = reactive({
  unencryptedL4Assets: { count: 0, rows: [] },
  staffSensitiveAccessAttempts: { count: 0, rows: [] },
  roleDistribution: null
})
const pendingRisks = ref([])

const safeText = (value) => sanitizeText(value)

const fetchCompliance = async () => {
  try {
    const { data } = await request.get('/api/compliance/check')
    summary.score = Number(data.summary?.score || 0)
    summary.pendingRiskCount = Number(data.summary?.pendingRiskCount || 0)
    checks.unencryptedL4Assets = data.checks?.unencryptedL4Assets || { count: 0, rows: [] }
    checks.staffSensitiveAccessAttempts = data.checks?.staffSensitiveAccessAttempts || { count: 0, rows: [] }
    checks.roleDistribution = data.checks?.roleDistribution || null
    pendingRisks.value = Array.isArray(data.pendingRisks) ? data.pendingRisks : []
  } catch (error) {
    ElMessage.error(error.response?.data?.message || '获取合规自检结果失败')
  }
}

onMounted(() => {
  fetchCompliance()
})
</script>

<style scoped>
.score-card {
  margin-bottom: 16px;
}

.score-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 16px;
}

.score-meta {
  margin-top: 10px;
  color: #606266;
}

.panel-title {
  font-weight: 600;
}

.stats-row {
  margin-top: 16px;
}

.stat-number {
  font-size: 30px;
  font-weight: 700;
  color: #303133;
  text-align: center;
}
</style>
