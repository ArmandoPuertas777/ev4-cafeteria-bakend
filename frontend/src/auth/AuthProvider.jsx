import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react'
import api from '../api/client.js'
import {
  clearTokens,
  getAccessToken,
  getRefreshToken,
  saveTokens,
} from './tokenStorage.js'
import { AuthContext } from './authContext.js'

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [sessionMessage, setSessionMessage] = useState('')

  useEffect(() => {
    let active = true

    const handleExpiredSession = () => {
      if (active) {
        setUser(null)
        setIsLoading(false)
        setSessionMessage('Tu sesión expiró. Inicia sesión nuevamente.')
      }
    }
    window.addEventListener('fiores:session-expired', handleExpiredSession)

    async function restoreSession() {
      if (!getAccessToken() && !getRefreshToken()) {
        setIsLoading(false)
        return
      }

      try {
        const { data } = await api.get('/me/')
        if (active) {
          setUser(data)
        }
      } catch (error) {
        if (error.response?.status === 401) {
          clearTokens()
        } else if (active) {
          setSessionMessage(
            'No se pudo comprobar la sesión. Verifica la conexión con el servidor.',
          )
        }
        if (active) {
          setUser(null)
        }
      } finally {
        if (active) {
          setIsLoading(false)
        }
      }
    }

    restoreSession()

    return () => {
      active = false
      window.removeEventListener('fiores:session-expired', handleExpiredSession)
    }
  }, [])

  const login = useCallback(async (credentials) => {
    setSessionMessage('')
    const { data } = await api.post('/auth/login/', credentials)
    if (!data.access || !data.refresh) {
      throw new Error('La respuesta de autenticación no contiene tokens válidos.')
    }
    saveTokens(data.access, data.refresh)

    try {
      const { data: currentUser } = await api.get('/me/')
      setUser(currentUser)
      return currentUser
    } catch (error) {
      clearTokens()
      setUser(null)
      throw error
    }
  }, [])

  const logout = useCallback(() => {
    clearTokens()
    setUser(null)
    setSessionMessage('')
  }, [])

  const value = useMemo(
    () => ({
      user,
      isLoading,
      sessionMessage,
      login,
      logout,
    }),
    [user, isLoading, sessionMessage, login, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
