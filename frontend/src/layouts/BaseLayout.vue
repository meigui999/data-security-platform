<template>
  <el-container class="layout-container">
    <el-aside class="layout-aside" width="240px">
      <div class="aside-logo">
        <div class="logo-icon">
          <el-icon :size="22"><Lock /></el-icon>
        </div>
        <span class="logo-text">数据安全平台</span>
      </div>
      <el-menu
        :default-active="activeMenu"
        class="layout-menu"
        background-color="#0f172a"
        text-color="#94a3b8"
        active-text-color="#38bdf8"
        router
      >
        <el-menu-item index="/">
          <el-icon><HomeFilled /></el-icon>
          <span>工作台</span>
        </el-menu-item>
        <el-menu-item index="/assets">
          <el-icon><Coin /></el-icon>
          <span>数据资产管理</span>
        </el-menu-item>
        <el-menu-item v-if="canAudit" index="/audit-logs">
          <el-icon><Document /></el-icon>
          <span>审计日志</span>
        </el-menu-item>
        <el-menu-item v-if="canAudit" index="/compliance">
          <el-icon><CircleCheck /></el-icon>
          <span>合规自检</span>
        </el-menu-item>
        <el-menu-item v-if="canAudit" index="/compliance-gap">
          <el-icon><WarningFilled /></el-icon>
          <span>合规差距分析</span>
        </el-menu-item>
        <el-menu-item v-if="canAudit" index="/sensitive-data">
          <el-icon><View /></el-icon>
          <span>敏感数据识别</span>
        </el-menu-item>
        <el-menu-item v-if="canManageUsers" index="/accounts">
          <el-icon><User /></el-icon>
          <span>账号管理</span>
        </el-menu-item>
      </el-menu>
    </el-aside>
    <el-container>
      <el-header class="layout-header">
        <div class="header-left">
          <span class="header-title">数据安全合规管理平台</span>
        </div>
        <div class="header-right">
          <el-tag :type="roleTagType" effect="dark" round class="role-tag">
            {{ roleLabel }}
          </el-tag>
          <div class="user-info">
            <el-icon :size="16"><UserFilled /></el-icon>
            <span class="username">{{ userStore.user?.username || '用户' }}</span>
          </div>
          <el-button link class="logout-btn" @click="handleLogout">
            <el-icon :size="16"><SwitchButton /></el-icon>
            <span>退出</span>
          </el-button>
        </div>
      </el-header>
      <el-main class="layout-main">
        <router-view />
      </el-main>
    </el-container>
  </el-container>
</template>

<script setup>
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { HomeFilled, Coin, Document, CircleCheck, Lock, UserFilled, SwitchButton, User, WarningFilled, View } from '@element-plus/icons-vue'
import { useUserStore } from '@/stores/user'

const route = useRoute()
const router = useRouter()
const userStore = useUserStore()
const activeMenu = computed(() => route.path)
const canAudit = computed(() => ['admin', 'auditor'].includes(userStore.role))
const canManageUsers = computed(() => ['admin', 'auditor'].includes(userStore.role))

const roleLabel = computed(() => {
  const map = { admin: '管理员', auditor: '审计员', staff: '普通用户' }
  return map[userStore.role] || '普通用户'
})

const roleTagType = computed(() => {
  const map = { admin: 'danger', auditor: 'warning', staff: 'info' }
  return map[userStore.role] || 'info'
})

const handleLogout = () => {
  userStore.clearAuth()
  ElMessage.success('已退出登录')
  router.push('/login')
}
</script>

<style scoped>
.layout-container {
  min-height: 100vh;
  background: #f1f5f9;
}

.layout-aside {
  background: #0f172a;
  box-shadow: 2px 0 12px rgba(0, 0, 0, 0.15);
  z-index: 10;
}

.aside-logo {
  height: 64px;
  display: flex;
  align-items: center;
  padding: 0 20px;
  gap: 12px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.06);
}

.logo-icon {
  width: 36px;
  height: 36px;
  border-radius: 10px;
  background: linear-gradient(135deg, #38bdf8, #818cf8);
  display: flex;
  align-items: center;
  justify-content: center;
  color: #fff;
  flex-shrink: 0;
}

.logo-text {
  color: #f1f5f9;
  font-size: 16px;
  font-weight: 700;
  letter-spacing: 0.5px;
}

.layout-menu {
  border-right: none;
  padding-top: 8px;
}

.layout-menu .el-menu-item {
  margin: 4px 12px;
  border-radius: 8px;
  height: 44px;
  line-height: 44px;
  transition: all 0.2s ease;
}

.layout-menu .el-menu-item:hover {
  background-color: rgba(56, 189, 248, 0.08) !important;
}

.layout-menu .el-menu-item.is-active {
  background: linear-gradient(135deg, rgba(56, 189, 248, 0.15), rgba(129, 140, 248, 0.12)) !important;
  color: #38bdf8 !important;
  font-weight: 600;
}

.layout-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  background: #fff;
  color: #1e293b;
  padding: 0 28px;
  height: 64px;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.06);
  z-index: 5;
}

.header-title {
  font-size: 17px;
  font-weight: 700;
  color: #0f172a;
  letter-spacing: 0.5px;
}

.header-right {
  display: flex;
  align-items: center;
  gap: 16px;
}

.role-tag {
  font-size: 12px;
  padding: 0 12px;
  height: 26px;
  line-height: 26px;
}

.user-info {
  display: flex;
  align-items: center;
  gap: 6px;
  color: #475569;
  font-size: 14px;
}

.username {
  color: #334155;
  font-weight: 500;
}

.logout-btn {
  color: #ef4444 !important;
  font-size: 13px;
  display: flex;
  align-items: center;
  gap: 4px;
}

.logout-btn:hover {
  color: #dc2626 !important;
}

.layout-main {
  padding: 24px;
  background: #f1f5f9;
}
</style>
