import axios from 'axios'
import {
  clearTokens,
  getAccessToken,
  getRefreshToken,
  saveTokens,
} from '../auth/tokenStorage.js'

const apiOrigin = import.meta.env.VITE_API_ORIGIN?.replace(/\/+$/, '')
const baseURL = apiOrigin
  ? `${apiOrigin}/api`
  : import.meta.env.VITE_API_URL || '/api'
const api = axios.create({ baseURL })
const refreshClient = axios.create({ baseURL })

let refreshPromise

function expireSession() {
  clearTokens()
  window.dispatchEvent(new Event('fiores:session-expired'))
}

function isAuthenticationEndpoint(url = '') {
  return url.includes('/auth/login/') || url.includes('/auth/refresh/')
}

api.interceptors.request.use((config) => {
  const accessToken = getAccessToken()
  if (accessToken) {
    config.headers.Authorization = `Bearer ${accessToken}`
  }
  return config
})

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const request = error.config
    if (
      error.response?.status !== 401
      || !request
      || isAuthenticationEndpoint(request.url)
    ) {
      return Promise.reject(error)
    }

    if (request._retry) {
      expireSession()
      return Promise.reject(error)
    }

    const refreshToken = getRefreshToken()
    if (!refreshToken) {
      expireSession()
      return Promise.reject(error)
    }

    request._retry = true
    try {
      if (!refreshPromise) {
        refreshPromise = refreshClient
          .post('/auth/refresh/', { refresh: refreshToken })
          .then(({ data }) => {
            if (!data.access) {
              throw new Error('La API no devolvió un token de acceso.')
            }
            if (getRefreshToken() !== refreshToken) {
              throw new Error('La sesión cambió durante la renovación.')
            }
            saveTokens(data.access, data.refresh || refreshToken)
            return data.access
          })
          .catch((refreshError) => {
            if (
              refreshError.response?.status === 401
              || refreshError.response?.status === 403
            ) {
              expireSession()
            }
            throw refreshError
          })
          .finally(() => {
            refreshPromise = undefined
          })
      }

      const accessToken = await refreshPromise
      request.headers.Authorization = `Bearer ${accessToken}`
      return api(request)
    } catch (refreshError) {
      return Promise.reject(refreshError)
    }
  },
)

export default api
