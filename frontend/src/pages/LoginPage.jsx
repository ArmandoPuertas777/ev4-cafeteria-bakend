import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/useAuth.js'
import { getRoleHomePath } from '../auth/roles.js'

function getLoginError(error) {
  if (error.response?.status === 401) {
    return 'El usuario o la contraseña no son correctos.'
  }
  if (error.response?.status >= 500) {
    return 'El servidor no está disponible. Inténtalo nuevamente más tarde.'
  }
  if (!error.response) {
    return 'No se pudo conectar con el servidor. Inténtalo nuevamente.'
  }
  return error.response.data?.detail || 'No fue posible iniciar sesión.'
}

export function LoginPage() {
  const { user, isLoading, login, sessionMessage } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [errorMessage, setErrorMessage] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  if (isLoading) {
    return <main className="loading-screen">Cargando sesión…</main>
  }

  if (user) {
    return <Navigate to={getRoleHomePath(user)} replace />
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setErrorMessage('')
    setIsSubmitting(true)

    try {
      const authenticatedUser = await login({ username, password })
      const requestedPath = location.state?.from?.pathname
      navigate(requestedPath || getRoleHomePath(authenticatedUser), { replace: true })
    } catch (error) {
      setErrorMessage(getLoginError(error))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <main className="auth-page">
      <section className="brand-panel">
        <Link className="brand-lockup" to="/" aria-label="Cafetería Fiores">
          <span className="brand-mark">F</span>
          <span>CAFETERÍA <strong>FIORES</strong></span>
        </Link>
        <div className="brand-copy">
          <p className="eyebrow">Un momento para ti</p>
          <h1>El aroma de un buen día.</h1>
          <p>Tu espacio para disfrutar lo simple, una taza a la vez.</p>
        </div>
        <div className="brand-footer">Café preparado con cariño · Desde 2024</div>
      </section>

      <section className="login-panel">
        <div className="login-content">
          <p className="eyebrow">Bienvenido a Fiores</p>
          <h2>Inicia sesión</h2>
          <p className="login-description">
            Ingresa tus datos para continuar a tu espacio.
          </p>

          {sessionMessage && (
            <div className="form-message form-message-info" role="status">
              {sessionMessage}
            </div>
          )}
          {errorMessage && (
            <div className="form-message form-message-error" role="alert">
              {errorMessage}
            </div>
          )}

          <form className="login-form" onSubmit={handleSubmit}>
            <label htmlFor="username">Usuario</label>
            <input
              autoComplete="username"
              id="username"
              name="username"
              onChange={(event) => setUsername(event.target.value)}
              placeholder="Tu nombre de usuario"
              required
              value={username}
            />

            <label htmlFor="password">Contraseña</label>
            <input
              autoComplete="current-password"
              id="password"
              name="password"
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Ingresa tu contraseña"
              required
              type="password"
              value={password}
            />

            <button
              className="button button-primary"
              disabled={isSubmitting}
              type="submit"
            >
              {isSubmitting ? 'Ingresando…' : 'Ingresar'}
            </button>
          </form>

          <p className="login-footnote">
            ¿Necesitas ayuda? Contacta al encargado de la cafetería.
          </p>
        </div>
      </section>
    </main>
  )
}
