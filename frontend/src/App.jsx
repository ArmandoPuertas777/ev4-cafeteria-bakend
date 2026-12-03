import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useNavigate,
} from 'react-router-dom'
import { AuthProvider } from './auth/AuthProvider.jsx'
import { useAuth } from './auth/useAuth.js'
import { getRoleHomePath, ROLE } from './auth/roles.js'
import { ProtectedRoute } from './components/ProtectedRoute.jsx'
import { ClientWorkspace } from './pages/ClientWorkspace.jsx'
import { ManagerWorkspace } from './pages/ManagerWorkspace.jsx'
import { LoginPage } from './pages/LoginPage.jsx'
import { RoleDashboard } from './pages/RoleDashboard.jsx'
import './App.css'

function HomeRedirect() {
  const { user, isLoading } = useAuth()

  if (isLoading) {
    return <main className="loading-screen">Cargando sesión…</main>
  }

  return <Navigate to={getRoleHomePath(user)} replace />
}

function AccessDeniedPage() {
  const { logout } = useAuth()
  const navigate = useNavigate()

  return (
    <main className="message-screen">
      <section className="message-card">
        <span className="brand-mark" aria-hidden="true">F</span>
        <p className="eyebrow">Acceso restringido</p>
        <h1>Tu cuenta no tiene acceso a esta sección.</h1>
        <p>Si necesitas acceso, comunícate con el encargado de la cafetería.</p>
        <button
          className="button button-secondary"
          onClick={() => {
            logout()
            navigate('/login', { replace: true })
          }}
          type="button"
        >
          Cerrar sesión
        </button>
      </section>
    </main>
  )
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/sin-acceso" element={<AccessDeniedPage />} />
      <Route element={<ProtectedRoute allowedRoles={[ROLE.CLIENT]} />}>
        <Route
          path="/cliente"
          element={(
            <RoleDashboard title="Espacio de cliente" role={ROLE.CLIENT}>
              <ClientWorkspace />
            </RoleDashboard>
          )}
        />
      </Route>
      <Route element={<ProtectedRoute allowedRoles={[ROLE.MANAGER]} />}>
        <Route
          path="/encargado"
          element={(
            <RoleDashboard title="Panel de encargado" role={ROLE.MANAGER}>
              <ManagerWorkspace />
            </RoleDashboard>
          )}
        />
      </Route>
      <Route path="/" element={<HomeRedirect />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  )
}

export default App
