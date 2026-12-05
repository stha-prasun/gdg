import { Navigate, Route, Routes } from 'react-router'
import { AdminPage } from './pages/AdminPage'
import { CitizenPage } from './pages/CitizenPage'
import { HomePage } from './pages/HomePage'

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/admin" element={<AdminPage />} />
      <Route path="/citizen" element={<CitizenPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
