/* eslint-disable react-refresh/only-export-components -- hook colocated with provider for this app size */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { setActorName } from '../lib/store'

const AuthContext = createContext(null)

const SESSION_KEY = 'mobile_shop_admin_session_v1'

function readSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY)
    if (!raw) return null
    return JSON.parse(raw)
  } catch {
    return null
  }
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(() => readSession())

  useEffect(() => {
    if (session?.name) setActorName(session.name)
  }, [session])

  const login = useCallback(({ email, name }) => {
    const next = {
      email: email.trim(),
      name: (name || email).trim() || 'Admin',
    }
    localStorage.setItem(SESSION_KEY, JSON.stringify(next))
    setActorName(next.name)
    setSession(next)
  }, [])

  const logout = useCallback(() => {
    localStorage.removeItem(SESSION_KEY)
    setActorName('Admin')
    setSession(null)
  }, [])

  const value = useMemo(
    () => ({
      user: session,
      isAuthed: Boolean(session),
      login,
      logout,
    }),
    [session, login, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
