import { defineStore } from 'pinia'
import request from '@/utils/request'

export const useUserStore = defineStore('user', {
  state: () => ({
    token: localStorage.getItem('token') || '',
    user: JSON.parse(localStorage.getItem('userInfo') || 'null')
  }),
  getters: {
    isLoggedIn: (state) => Boolean(state.token),
    role: (state) => state.user?.role || ''
  },
  actions: {
    setAuth(token, user) {
      this.token = token
      this.user = user
      localStorage.setItem('token', token)
      localStorage.setItem('userInfo', JSON.stringify(user))
    },
    clearAuth() {
      this.token = ''
      this.user = null
      localStorage.removeItem('token')
      localStorage.removeItem('userInfo')
    },
    async login(payload) {
      const { data } = await request.post('/api/auth/login', payload)
      this.setAuth(data.token, data.user)
      return data
    },
    async fetchMe() {
      const { data } = await request.get('/api/auth/me')
      this.user = data.user
      localStorage.setItem('userInfo', JSON.stringify(data.user))
      return data.user
    },
    async register(payload) {
      const { data } = await request.post('/api/auth/register', payload)
      return data
    }
  }
})
