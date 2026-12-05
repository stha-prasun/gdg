import { Navigate, Route, Routes } from 'react-router'
import { RequireAdmin } from './components/RequireAdmin'
import { AdminLoginPage } from './pages/AdminLoginPage'
import { AdminPage } from './pages/AdminPage'
import { CitizenPage } from './pages/CitizenPage'

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<CitizenPage />} />
      <Route path="/citizen" element={<Navigate to="/" replace />} />
      <Route path="/admin/login" element={<AdminLoginPage />} />
      <Route
        path="/admin"
        element={
          <RequireAdmin>
            <AdminPage />
          </RequireAdmin>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
