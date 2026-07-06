import { createRouter, createWebHistory } from 'vue-router'
import { useUserStore } from '@/stores/user'

const Login = () => import('@/views/Login.vue')
const BaseLayout = () => import('@/layouts/BaseLayout.vue')
const Dashboard = () => import('@/views/Dashboard.vue')
const DataAssets = () => import('@/views/DataAssets.vue')
const AuditLogs = () => import('@/views/AuditLogs.vue')
const Compliance = () => import('@/views/Compliance.vue')
const ComplianceGap = () => import('@/views/ComplianceGap.vue')
const SensitiveData = () => import('@/views/SensitiveData.vue')
const AccountManage = () => import('@/views/AccountManage.vue')

const rolePermissions = {
  admin: new Set(['view', 'edit', 'delete', 'export', 'audit']),
  staff: new Set(['view', 'edit']),
  auditor: new Set(['view', 'audit'])
}

const routes = [
  {
    path: '/login',
    name: 'Login',
    component: Login,
    meta: { title: '登录', guestOnly: true }
  },
  {
    path: '/',
    component: BaseLayout,
    meta: { requiresAuth: true },
    children: [
      {
        path: '',
        name: 'Dashboard',
        component: Dashboard,
        meta: { title: '工作台', requiresAuth: true }
      },
      {
        path: 'assets',
        name: 'DataAssets',
        component: DataAssets,
        meta: { title: '数据资产管理', requiresAuth: true }
      },
      {
        path: 'audit-logs',
        name: 'AuditLogs',
        component: AuditLogs,
        meta: { title: '审计日志', requiresAuth: true, requiredAction: 'audit' }
      },
      {
        path: 'compliance',
        name: 'Compliance',
        component: Compliance,
        meta: { title: '合规自检', requiresAuth: true, requiredAction: 'audit' }
      },
      {
        path: 'compliance-gap',
        name: 'ComplianceGap',
        component: ComplianceGap,
        meta: { title: '合规差距分析', requiresAuth: true, requiredAction: 'audit' }
      },
      {
        path: 'sensitive-data',
        name: 'SensitiveData',
        component: SensitiveData,
        meta: { title: '敏感数据识别', requiresAuth: true, requiredAction: 'audit' }
      },
      {
        path: 'accounts',
        name: 'AccountManage',
        component: AccountManage,
        meta: { title: '账号管理', requiresAuth: true, roles: ['admin', 'auditor'] }
      }
    ]
  },
  {
    path: '/:pathMatch(.*)*',
    redirect: '/'
  }
]

const router = createRouter({
  history: createWebHistory(),
  routes
})

router.beforeEach((to, from, next) => {
  const userStore = useUserStore()

  if (to.meta.title) {
    document.title = `${to.meta.title} - 数据安全平台`
  }

  if (to.meta.guestOnly && userStore.isLoggedIn) {
    next('/')
    return
  }

  if (to.meta.requiresAuth && !userStore.isLoggedIn) {
    next('/login')
    return
  }

  if (to.meta.requiredAction) {
    const permissions = rolePermissions[userStore.role] || new Set()
    if (!permissions.has(to.meta.requiredAction)) {
      next('/')
      return
    }
  }

  if (to.meta.roles && !to.meta.roles.includes(userStore.role)) {
    next('/')
    return
  }

  next()
})

export default router
