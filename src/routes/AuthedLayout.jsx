import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { DateRangeProvider } from '../contexts/DateRangeContext'

export function AuthedLayout() {
  const { isAuthed } = useAuth()
  const location = useLocation()
  if (!isAuthed) return <Navigate to="/login" replace state={{ from: location }} />
  return (
    <DateRangeProvider>
      <Outlet />
    </DateRangeProvider>
  )
}
