import { Navigate, Route, Routes } from 'react-router'
import { RequireAdmin } from './components/RequireAdmin'
import { AdminLoginPage } from './pages/AdminLoginPage'
import { AdminPage } from './pages/AdminPage'
import { CitizenPage } from './pages/CitizenPage'
import { HomePage } from './pages/HomePage'

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/admin/login" element={<AdminLoginPage />} />
      <Route
        path="/admin"
        element={
          <RequireAdmin>
            <AdminPage />
          </RequireAdmin>
        }
      />
      <Route path="/citizen" element={<CitizenPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
