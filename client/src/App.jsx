import { useEffect, useRef } from 'react'
import { Route, Routes, useNavigate } from 'react-router-dom'
import { getUser, handleAuthCallback } from '@netlify/identity'
import Home from './pages/Home'
import Layout from './pages/Layout'
import Dashboard from './pages/Dashboard'
import ResumeBuilder from './pages/ResumeBuilder'
import Preview from './pages/Preview'
import Login from './pages/Login'
import { useDispatch } from 'react-redux'
import { login, logout, setLoading } from './app/features/authSlice'
import toast, { Toaster } from 'react-hot-toast'

const App = () => {

  const dispatch = useDispatch()
  const navigate = useNavigate()
  const initialized = useRef(false)

  useEffect(() => {
    if (initialized.current) return
    initialized.current = true
    async function restoreSession() {
      try {
        localStorage.removeItem('token')
        const callback = await handleAuthCallback()
        if (callback?.type === 'recovery') {
          dispatch(logout())
          navigate('/login', { replace: true, state: { resetPassword: true } })
          return
        }
        const user = callback?.user ?? await getUser()
        if (user) dispatch(login(user))
        if (callback?.type === 'confirmation') {
          toast.success('Email confirmed. You’re signed in.')
          navigate('/app', { replace: true })
        }
      } catch (error) {
        toast.error(error.message)
      } finally {
        dispatch(setLoading(false))
      }
    }
    void restoreSession()
  }, [dispatch, navigate])

  return (
    <>
    <Toaster/>
    <Routes>
      <Route path='/' element={<Home />} />
      <Route path='login' element={<Login />} />
      <Route path='app' element={<Layout />}>
        <Route index element={<Dashboard />} />
        <Route path='builder/:resumeId' element={<ResumeBuilder />} />
      </Route>
      <Route path='app/view/:resumeId' element={<Preview />} />
    </Routes>
    </>
  )
}

export default App
