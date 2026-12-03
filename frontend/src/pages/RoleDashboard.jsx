import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/useAuth.js'
import '../workspaces.css'

export function RoleDashboard({ title, role, children }) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  function handleLogout() {
    logout()
    navigate('/login', { replace: true })
  }

  return (
    <main className="dashboard-page">
      <header className="dashboard-header">
        <Link className="brand-lockup" to="/" aria-label="Cafetería Fiores">
          <span className="brand-mark">F</span>
          <span>CAFETERÍA <strong>FIORES</strong></span>
        </Link>
        <button className="button button-secondary" onClick={handleLogout} type="button">
          Cerrar sesión
        </button>
      </header>
      <div className="dashboard-main">
        <section className="dashboard-card dashboard-welcome">
          <div>
            <p className="eyebrow">Sesión iniciada</p>
            <h1>{title}</h1>
          </div>
          <p>
            Hola, <strong>{user.username}</strong>. Tu rol es{' '}
            <span className="role-pill">{role}</span>.
          </p>
        </section>
        {children}
      </div>
    </main>
  )
}
