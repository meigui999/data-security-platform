<template>
  <div class="account-manage-page">
    <div class="page-header">
      <div class="page-header-left">
        <h2 class="page-title">账号管理</h2>
        <p class="page-subtitle">管理系统用户账号，分配角色权限</p>
      </div>
      <div class="page-header-right">
        <span class="account-count">
          共 <strong>{{ users.length }}</strong> 个账号
        </span>
      </div>
    </div>

    <div class="content-card">
      <div class="toolbar">
        <div class="left-actions">
          <el-button v-if="isAdmin" class="btn-create" @click="openCreateDialog">
            <span class="btn-icon">+</span>
            新增账号
          </el-button>
        </div>
        <div class="right-actions">
          <el-input
            v-model="keyword"
            placeholder="按用户名搜索..."
            clearable
            class="search-input"
            @keyup.enter="fetchUsers"
            @clear="fetchUsers"
          >
            <template #prefix>
              <span class="search-icon">🔍</span>
            </template>
          </el-input>
        </div>
      </div>

      <el-table :data="users" v-loading="loading" class="account-table" :header-cell-class-name="headerCellClass">
        <el-table-column prop="id" label="用户ID" width="100" />
        <el-table-column prop="username" label="用户名" min-width="160">
          <template #default="{ row }">
            <span class="username-cell">{{ safeText(row.username) }}</span>
          </template>
        </el-table-column>
        <el-table-column prop="role" label="角色" width="140" align="center">
          <template #default="{ row }">
            <span :class="['role-pill', `role-${row.role}`]">
              {{ roleLabel(row.role) }}
            </span>
          </template>
        </el-table-column>
        <el-table-column prop="created_at" label="创建时间" min-width="180">
          <template #default="{ row }">
            <span class="time-cell">{{ formatTime(row.created_at) }}</span>
          </template>
        </el-table-column>
        <el-table-column prop="updated_at" label="最近更新" min-width="180">
          <template #default="{ row }">
            <span class="time-cell">{{ formatTime(row.updated_at) }}</span>
          </template>
        </el-table-column>
        <el-table-column v-if="isAdmin" label="操作" width="170" fixed="right" align="center">
          <template #default="{ row }">
            <el-button link class="action-edit" @click="openEditDialog(row)">编辑</el-button>
            <el-button link class="action-delete" @click="handleDelete(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="pagination-wrapper" v-if="pagination.total > 0">
        <el-pagination
          v-model:current-page="pagination.page"
          :page-size="pagination.limit"
          :total="pagination.total"
          layout="total, prev, pager, next"
          @current-change="fetchUsers"
        />
      </div>
    </div>

    <el-dialog :title="isEdit ? '编辑账号' : '新增账号'" v-model="dialogVisible" width="480px" class="account-dialog" :close-on-click-modal="false">
      <el-form ref="formRef" :model="formModel" :rules="formRules" label-width="80px">
        <el-form-item v-if="!isEdit" label="用户名" prop="username">
          <el-input v-model="formModel.username" placeholder="请输入用户名" />
        </el-form-item>
        <el-form-item v-if="!isEdit" label="密码" prop="password">
          <el-input v-model="formModel.password" type="password" placeholder="请输入密码" show-password />
        </el-form-item>
        <el-form-item label="角色" prop="role">
          <el-select v-model="formModel.role" placeholder="请选择角色" class="full-width">
            <el-option label="管理员 (admin)" value="admin" />
            <el-option label="审计员 (auditor)" value="auditor" />
            <el-option label="普通用户 (staff)" value="staff" />
          </el-select>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="submitLoading" @click="handleSubmit">
          {{ isEdit ? '保存修改' : '确认新增' }}
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import request from '@/utils/request'
import { useUserStore } from '@/stores/user'
import { sanitizeText } from '@/utils/sanitize'

const loading = ref(false)
const submitLoading = ref(false)
const keyword = ref('')
const users = ref([])
const dialogVisible = ref(false)
const isEdit = ref(false)
const editingId = ref(null)
const formRef = ref()
const formModel = reactive({
  username: '',
  password: '',
  role: 'staff'
})
const pagination = reactive({
  page: 1,
  limit: 10,
  total: 0,
  pages: 0
})

const userStore = useUserStore()
const isAdmin = computed(() => userStore.role === 'admin')

const formRules = {
  role: [{ required: true, message: '请选择角色', trigger: 'change' }],
  username: [{ required: true, message: '请输入用户名', trigger: 'blur' }],
  password: [
    { required: true, message: '请输入密码', trigger: 'blur' },
    { min: 6, message: '密码至少6位', trigger: 'blur' }
  ]
}

const headerCellClass = () => 'custom-header-cell'

const roleLabel = (role) => {
  const map = { admin: '管理员', auditor: '审计员', staff: '普通用户' }
  return map[role] || role
}

const formatTime = (value) => {
  if (!value) return '-'
  return new Date(value).toLocaleString()
}

const safeText = (value) => sanitizeText(value)

const fetchUsers = async () => {
  try {
    loading.value = true
    const { data } = await request.get('/api/users', {
      params: {
        page: pagination.page,
        limit: pagination.limit,
        keyword: keyword.value || undefined
      }
    })
    users.value = data.data || []
    if (data.pagination) {
      pagination.total = data.pagination.total
      pagination.pages = data.pagination.pages
    }
  } catch (error) {
    console.error('获取用户列表失败:', error)
    const detail = error.response?.data?.detail || ''
    const msg = error.response?.data?.error || error.response?.data?.message || '获取用户列表失败'
    ElMessage.error(detail ? `${msg}: ${detail}` : msg)
  } finally {
    loading.value = false
  }
}

const resetForm = () => {
  formModel.username = ''
  formModel.password = ''
  formModel.role = 'staff'
  editingId.value = null
}

const openCreateDialog = () => {
  isEdit.value = false
  resetForm()
  dialogVisible.value = true
}

const openEditDialog = (row) => {
  isEdit.value = true
  editingId.value = row.id
  formModel.username = row.username
  formModel.password = ''
  formModel.role = row.role
  dialogVisible.value = true
}

const handleSubmit = async () => {
  if (!formRef.value) return
  try {
    const valid = await formRef.value.validate()
    if (!valid) return
    submitLoading.value = true

    if (isEdit.value) {
      await request.put(`/api/users/${editingId.value}`, {
        role: formModel.role
      })
      ElMessage.success('账号更新成功')
    } else {
      await request.post('/api/auth/register', {
        username: sanitizeText(formModel.username),
        password: formModel.password,
        role: formModel.role
      })
      ElMessage.success('账号创建成功')
    }

    dialogVisible.value = false
    await fetchUsers()
  } catch (error) {
    const msg = error.response?.data?.error || error.response?.data?.message || '提交失败，请稍后重试'
    ElMessage.error(msg)
  } finally {
    submitLoading.value = false
  }
}

const handleDelete = async (row) => {
  try {
    await ElMessageBox.confirm(`确认删除账号「${row.username}」吗？此操作不可恢复。`, '提示', {
      type: 'warning'
    })
    await request.delete(`/api/users/${row.id}`)
    ElMessage.success('账号删除成功')
    await fetchUsers()
  } catch (error) {
    if (error !== 'cancel') {
      const msg = error.response?.data?.error || error.response?.data?.message || '删除失败，请稍后重试'
      ElMessage.error(msg)
    }
  }
}

onMounted(() => {
  fetchUsers()
})
</script>

<style scoped>
.account-manage-page {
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
}

.page-subtitle {
  margin: 0;
  font-size: 13px;
  color: #64748b;
}

.page-header-right {
  display: flex;
  align-items: center;
}

.account-count {
  font-size: 13px;
  color: #64748b;
  background: #f1f5f9;
  padding: 6px 14px;
  border-radius: 20px;
}

.account-count strong {
  color: #0f172a;
  font-weight: 700;
}

.content-card {
  background: #fff;
  border-radius: 16px;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.06), 0 1px 2px rgba(0, 0, 0, 0.04);
  padding: 24px;
}

.toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 20px;
  flex-wrap: wrap;
  gap: 12px;
}

.left-actions {
  display: flex;
  gap: 10px;
}

.btn-create {
  background: linear-gradient(135deg, #10b981, #059669);
  color: #fff;
  border: none;
  border-radius: 10px;
  padding: 10px 20px;
  font-weight: 600;
  font-size: 14px;
  transition: all 0.2s ease;
}

.btn-create:hover {
  background: linear-gradient(135deg, #059669, #047857);
  transform: translateY(-1px);
  box-shadow: 0 4px 12px rgba(16, 185, 129, 0.35);
}

.btn-icon {
  font-weight: 700;
  margin-right: 4px;
}

.right-actions {
  display: flex;
  align-items: center;
}

.search-input {
  width: 260px;
}

.search-icon {
  font-size: 14px;
}

.account-table {
  width: 100%;
}

.username-cell {
  font-weight: 600;
  color: #1e293b;
}

.role-pill {
  display: inline-block;
  padding: 4px 14px;
  border-radius: 20px;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.3px;
}

.role-admin {
  background: #fef2f2;
  color: #dc2626;
  border: 1px solid #fecaca;
}

.role-auditor {
  background: #fffbeb;
  color: #d97706;
  border: 1px solid #fde68a;
}

.role-staff {
  background: #eff6ff;
  color: #2563eb;
  border: 1px solid #bfdbfe;
}

.time-cell {
  color: #64748b;
  font-size: 13px;
}

.action-edit {
  color: #6366f1;
  font-weight: 500;
}

.action-edit:hover {
  color: #4f46e5;
}

.action-delete {
  color: #ef4444;
  font-weight: 500;
}

.action-delete:hover {
  color: #dc2626;
}

.pagination-wrapper {
  display: flex;
  justify-content: flex-end;
  margin-top: 20px;
  padding-top: 16px;
  border-top: 1px solid #f1f5f9;
}

.full-width {
  width: 100%;
}
</style>
