<template>
  <div class="login-page">
    <div class="bg-layer">
      <div class="grid-pattern"></div>
      <div class="glow-orb glow-orb-1"></div>
      <div class="glow-orb glow-orb-2"></div>
    </div>

    <div class="login-layout">
      <div class="brand-panel">
        <div class="brand-content">
          <div class="shield-icon">
            <svg viewBox="0 0 80 96" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M40 4L8 18V44C8 66.4 21.6 87.2 40 92C58.4 87.2 72 66.4 72 44V18L40 4Z" fill="rgba(64,158,255,0.12)" stroke="rgba(64,158,255,0.45)" stroke-width="2"/>
              <path d="M40 14L16 25V46C16 64.8 27.2 82 40 86C52.8 82 64 64.8 64 46V25L40 14Z" fill="rgba(64,158,255,0.2)" stroke="rgba(64,158,255,0.6)" stroke-width="1.5"/>
              <path d="M34 52L38 56L48 44" stroke="#409EFF" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
          </div>
          <h1 class="brand-title">数据安全合规平台</h1>
          <p class="brand-subtitle">Data Security & Compliance Platform</p>
          <div class="feature-list">
            <div class="feature-item">
              <span class="feature-dot"></span>
              <span>数据资产分类分级管理</span>
            </div>
            <div class="feature-item">
              <span class="feature-dot"></span>
              <span>敏感数据自动识别与脱敏</span>
            </div>
            <div class="feature-item">
              <span class="feature-dot"></span>
              <span>全链路操作审计与风险预警</span>
            </div>
            <div class="feature-item">
              <span class="feature-dot"></span>
              <span>一键合规扫描与差距分析</span>
            </div>
          </div>
        </div>
      </div>

      <div class="form-panel">
        <div class="form-card">
          <div class="form-header">
            <h2 class="form-title">{{ mode === 'login' ? '欢迎回来' : '创建账号' }}</h2>
            <p class="form-desc">{{ mode === 'login' ? '请输入账号信息登录系统' : '注册一个新账号以使用平台' }}</p>
          </div>

          <el-form
            v-if="mode === 'login'"
            ref="loginFormRef"
            :model="loginForm"
            :rules="loginRules"
            class="login-form"
            size="large"
            @submit.prevent
          >
            <el-form-item prop="username">
              <el-input
                v-model="loginForm.username"
                placeholder="用户名"
                :prefix-icon="User"
                class="custom-input"
                autocomplete="username"
              />
            </el-form-item>

            <el-form-item prop="password">
              <el-input
                v-model="loginForm.password"
                type="password"
                placeholder="密码"
                :prefix-icon="Lock"
                show-password
                class="custom-input"
                autocomplete="current-password"
                @keyup.enter="handleLogin"
              />
            </el-form-item>

            <el-form-item>
              <el-button
                type="primary"
                :loading="loading"
                @click="handleLogin"
                class="submit-btn"
              >
                {{ loading ? '验证中...' : '登 录' }}
              </el-button>
            </el-form-item>
          </el-form>

          <el-form
            v-else
            ref="registerFormRef"
            :model="registerForm"
            :rules="registerRules"
            class="login-form"
            size="large"
            @submit.prevent
          >
            <el-form-item prop="username">
              <el-input
                v-model="registerForm.username"
                placeholder="用户名"
                :prefix-icon="User"
                class="custom-input"
                autocomplete="off"
              />
            </el-form-item>

            <el-form-item prop="password">
              <el-input
                v-model="registerForm.password"
                type="password"
                placeholder="密码（至少6位）"
                :prefix-icon="Lock"
                show-password
                class="custom-input"
                autocomplete="new-password"
              />
            </el-form-item>

            <el-form-item prop="confirmPassword">
              <el-input
                v-model="registerForm.confirmPassword"
                type="password"
                placeholder="确认密码"
                :prefix-icon="Lock"
                show-password
                class="custom-input"
                autocomplete="new-password"
                @keyup.enter="handleRegister"
              />
            </el-form-item>

            <el-form-item prop="role">
              <el-select v-model="registerForm.role" placeholder="选择角色" class="full-width custom-select">
                <el-option label="管理员" value="admin" />
                <el-option label="普通员工" value="staff" />
                <el-option label="审计员" value="auditor" />
              </el-select>
            </el-form-item>

            <el-form-item>
              <el-button
                type="primary"
                :loading="loading"
                @click="handleRegister"
                class="submit-btn"
              >
                {{ loading ? '注册中...' : '注 册' }}
              </el-button>
            </el-form-item>
          </el-form>

          <div class="switch-row">
            <span>{{ mode === 'login' ? '还没有账号？' : '已有账号？' }}</span>
            <el-button link type="primary" @click="toggleMode" class="switch-btn">
              {{ mode === 'login' ? '立即注册' : '去登录' }}
            </el-button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { User, Lock } from '@element-plus/icons-vue'
import { useUserStore } from '@/stores/user'

const router = useRouter()
const userStore = useUserStore()
const mode = ref('login')

const loginFormRef = ref()
const registerFormRef = ref()
const loading = ref(false)
const loginForm = reactive({ username: '', password: '' })
const registerForm = reactive({
  username: '',
  password: '',
  confirmPassword: '',
  role: 'staff'
})

const loginRules = {
  username: [{ required: true, message: '请输入用户名', trigger: 'blur' }],
  password: [{ required: true, message: '请输入密码', trigger: 'blur' }]
}

const validateConfirmPassword = (_rule, value, callback) => {
  if (!value) { callback(new Error('请确认密码')); return }
  if (value !== registerForm.password) { callback(new Error('两次输入的密码不一致')); return }
  callback()
}

const registerRules = {
  username: [{ required: true, message: '请输入用户名', trigger: 'blur' }],
  password: [
    { required: true, message: '请输入密码', trigger: 'blur' },
    { min: 6, message: '密码长度至少 6 位', trigger: 'blur' }
  ],
  confirmPassword: [{ validator: validateConfirmPassword, trigger: 'blur' }],
  role: [{ required: true, message: '请选择角色', trigger: 'change' }]
}

const handleLogin = async () => {
  if (!loginFormRef.value || loading.value) return
  loading.value = true
  try {
    await loginFormRef.value.validate()
    await userStore.login(loginForm)
    ElMessage.success('登录成功')
    await router.push('/')
  } catch (error) {
    if (!error.response) return
    ElMessage.error(error.response.data?.error || '登录失败，请检查用户名和密码')
  } finally {
    loading.value = false
  }
}

const handleRegister = async () => {
  if (!registerFormRef.value || loading.value) return
  loading.value = true
  try {
    await registerFormRef.value.validate()
    await userStore.register({
      username: registerForm.username,
      password: registerForm.password,
      role: registerForm.role
    })
    ElMessage.success('注册成功，请登录')
    loginForm.username = registerForm.username
    loginForm.password = ''
    registerForm.password = ''
    registerForm.confirmPassword = ''
    registerForm.role = 'staff'
    mode.value = 'login'
  } catch (error) {
    if (!error.response) return
    ElMessage.error(error.response.data?.error || '注册失败，请稍后重试')
  } finally {
    loading.value = false
  }
}

const toggleMode = () => {
  mode.value = mode.value === 'login' ? 'register' : 'login'
}
</script>

<style scoped>
.login-page {
  position: relative;
  width: 100vw;
  height: 100vh;
  overflow: hidden;
  background: #eef2f7;
}

.bg-layer {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.grid-pattern {
  position: absolute;
  inset: 0;
  background-image:
    linear-gradient(rgba(64, 158, 255, 0.04) 1px, transparent 1px),
    linear-gradient(90deg, rgba(64, 158, 255, 0.04) 1px, transparent 1px);
  background-size: 60px 60px;
}

.glow-orb {
  position: absolute;
  border-radius: 50%;
  filter: blur(100px);
  opacity: 0.25;
}

.glow-orb-1 {
  width: 500px;
  height: 500px;
  background: radial-gradient(circle, rgba(64, 158, 255, 0.3), transparent);
  top: -150px;
  left: -150px;
}

.glow-orb-2 {
  width: 400px;
  height: 400px;
  background: radial-gradient(circle, rgba(124, 108, 200, 0.25), transparent);
  bottom: -120px;
  right: -120px;
}

.login-layout {
  position: relative;
  display: flex;
  width: 100%;
  height: 100%;
  z-index: 1;
}

.brand-panel {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 60px;
}

.brand-content {
  max-width: 480px;
}

.shield-icon {
  width: 80px;
  height: 96px;
  margin-bottom: 32px;
  animation: shieldPulse 3s ease-in-out infinite;
}

@keyframes shieldPulse {
  0%, 100% { transform: scale(1); opacity: 1; }
  50% { transform: scale(1.05); opacity: 0.8; }
}

.brand-title {
  font-size: 32px;
  font-weight: 700;
  color: #1a2332;
  margin: 0 0 8px 0;
  letter-spacing: 2px;
}

.brand-subtitle {
  font-size: 14px;
  color: #7b8ba0;
  margin: 0 0 48px 0;
  letter-spacing: 3px;
  text-transform: uppercase;
}

.feature-list {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.feature-item {
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 14px;
  color: #5a6d80;
}

.feature-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #409EFF;
  box-shadow: 0 0 6px rgba(64, 158, 255, 0.4);
  flex-shrink: 0;
}

.form-panel {
  width: 480px;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 40px;
  background: #fff;
  border-left: 1px solid #e4eaf2;
}

.form-card {
  width: 100%;
  max-width: 380px;
}

.form-header {
  margin-bottom: 36px;
}

.form-title {
  font-size: 26px;
  font-weight: 600;
  color: #1a2332;
  margin: 0 0 8px 0;
}

.form-desc {
  font-size: 14px;
  color: #8c9aaa;
  margin: 0;
}

.login-form {
  margin-bottom: 24px;
}

.login-form :deep(.el-form-item) {
  margin-bottom: 20px;
}

.custom-input :deep(.el-input__wrapper) {
  background: #f5f7fa;
  border: 1px solid #e4eaf2;
  border-radius: 8px;
  box-shadow: none;
  transition: all 0.3s ease;
}

.custom-input :deep(.el-input__wrapper:hover) {
  border-color: #c0d0e0;
  background: #f0f3f8;
}

.custom-input :deep(.el-input__wrapper.is-focus) {
  border-color: #409EFF;
  box-shadow: 0 0 0 3px rgba(64, 158, 255, 0.1);
  background: #f0f3f8;
}

.custom-input :deep(.el-input__inner) {
  color: #2c3e50;
}

.custom-input :deep(.el-input__inner::placeholder) {
  color: #b0bec5;
}

.custom-input :deep(.el-input__prefix) {
  color: #b0bec5;
}

.custom-input :deep(.el-input__suffix) {
  color: #b0bec5;
}

.custom-input :deep(.el-input__inner:-webkit-autofill),
.custom-input :deep(.el-input__inner:-webkit-autofill:hover),
.custom-input :deep(.el-input__inner:-webkit-autofill:focus) {
  -webkit-box-shadow: 0 0 0 1000px #f5f7fa inset !important;
  -webkit-text-fill-color: #2c3e50 !important;
  transition: background-color 5000s ease-in-out 0s;
}

.custom-select :deep(.el-input__wrapper) {
  background: #f5f7fa;
  border: 1px solid #e4eaf2;
  border-radius: 8px;
  box-shadow: none;
}

.custom-select :deep(.el-input__wrapper:hover) {
  border-color: #c0d0e0;
}

.custom-select :deep(.el-input__inner) {
  color: #2c3e50;
}

.full-width {
  width: 100%;
}

.submit-btn {
  width: 100%;
  height: 46px;
  border-radius: 8px;
  font-size: 16px;
  letter-spacing: 4px;
  background: linear-gradient(135deg, #409EFF 0%, #337ecc 100%);
  border: none;
  transition: all 0.3s ease;
}

.submit-btn:hover {
  background: linear-gradient(135deg, #5aadff 0%, #409EFF 100%);
  box-shadow: 0 4px 20px rgba(64, 158, 255, 0.3);
  transform: translateY(-1px);
}

.submit-btn:active {
  transform: translateY(0);
}

.switch-row {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  font-size: 13px;
  color: #8c9aaa;
}

.switch-btn {
  font-size: 13px;
  padding: 0;
}

@media (max-width: 900px) {
  .brand-panel {
    display: none;
  }

  .form-panel {
    width: 100%;
    border-left: none;
  }
}

@media (max-width: 480px) {
  .form-panel {
    padding: 24px;
  }

  .form-card {
    max-width: 100%;
  }

  .form-title {
    font-size: 22px;
  }
}
</style>