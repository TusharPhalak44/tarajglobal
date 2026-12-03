import axios from 'axios'

const api = axios.create({
  baseURL: '/api',
  headers: {
    'Content-Type': 'application/json',
  },
})

// Request interceptor
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token')
    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }
    return config
  },
  (error) => {
    return Promise.reject(error)
  }
)

// Response interceptor
api.interceptors.response.use(
  (response) => response,
  (error) => {
    // Only redirect to login on 401 for authenticated/admin sessions, never hijack public browsing
    const hadSession = Boolean(localStorage.getItem('token'))
    const isProtectedPath = typeof window !== 'undefined' && /^\/(admin|user)(\/|$)/.test(window.location.pathname)
    if (
      error.response?.status === 401 &&
      !error.config?.url?.includes('/auth/login') &&
      !error.config?.url?.includes('/auth/change-password') &&
      (hadSession || isProtectedPath)
    ) {
      localStorage.removeItem('token')
      localStorage.removeItem('refreshToken')
      localStorage.removeItem('user')
      if (isProtectedPath) {
        window.location.href = '/loginadmin'
      }
    }
    return Promise.reject(error)
  }
)

export default api
