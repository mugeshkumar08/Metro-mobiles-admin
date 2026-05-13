import { useEffect } from 'react'
import { useBlocker } from 'react-router-dom'

export function useDirtyBlocker(isDirty) {
  const blocker = useBlocker(isDirty)

  useEffect(() => {
    if (!isDirty) return
    const fn = (e) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', fn)
    return () => window.removeEventListener('beforeunload', fn)
  }, [isDirty])

  useEffect(() => {
    if (blocker.state !== 'blocked') return
    const ok = window.confirm('You have unsaved changes. Leave this page anyway?')
    if (ok) blocker.proceed()
    else blocker.reset()
  }, [blocker])
}
