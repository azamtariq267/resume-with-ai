import { Lock, Mail, User2Icon } from 'lucide-react'
import React from 'react'
import { login as signIn, requestPasswordRecovery, signup, updateUser } from '@netlify/identity'
import { useDispatch } from 'react-redux'
import { useLocation, useNavigate } from 'react-router-dom'
import { login } from '../app/features/authSlice'
import toast from 'react-hot-toast'

const Login = () => {
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const { pathname, state: locationState } = useLocation()
  const resetting = locationState?.resetPassword === true

  const query = new URLSearchParams(window.location.search)
  const urlState = query.get('state')

  const [state, setState] = React.useState(urlState === 'register' ? 'register' : 'login')
  const [loading, setLoading] = React.useState(false)

  const [formData, setFormData] = React.useState({
    name: '',
    email: '',
    password: ''
  })

  const handleSubmit = async (e) => {
    e.preventDefault()
    setLoading(true)
    try {
      const { email, password, name } = formData
      if (resetting) {
        dispatch(login(await updateUser({ password })))
        toast.success('Password updated.')
      } else if (state === 'register') {
        const user = await signup(email.trim(), password, { full_name: name.trim() })
        if (!user.emailVerified) {
          toast.success('Check your email to confirm your account.')
          setState('login')
          setFormData(prev => ({ ...prev, password: '' }))
          return
        }
        dispatch(login(user))
      } else {
        dispatch(login(await signIn(email.trim(), password)))
      }
      navigate(pathname.startsWith('/app/') ? pathname : '/app', { replace: true })
    } catch (error) {
      toast.error(error.message)
    } finally {
      setLoading(false)
    }
  }

  const sendRecoveryEmail = async () => {
    if (!formData.email.trim()) return toast.error('Enter your email first.')
    setLoading(true)
    try {
      await requestPasswordRecovery(formData.email.trim())
      toast.success('If an account exists, check your email for a reset link.')
    } catch (error) {
      toast.error(error.message)
    } finally {
      setLoading(false)
    }
  }

  const handleChange = (e) => {
    const { name, value } = e.target
    setFormData(prev => ({ ...prev, [name]: value }))
  }

  const toggleState = () => {
    setState(prev => prev === "login" ? "register" : "login")
    setFormData({ name: '', email: '', password: '' }) // ← clear form on switch
  }

  const heading = resetting ? 'Set a new password' : state === 'register' ? 'Sign up' : 'Login'

  return (
    <div className='flex items-center justify-center min-h-screen bg-gray-50'>
      <form onSubmit={handleSubmit} className="sm:w-[350px] w-full text-center border border-gray-300/60 rounded-2xl px-8 bg-white">
        <h1 className="text-gray-900 text-3xl mt-10 font-medium">
          {heading}
        </h1>
        <p className="text-gray-500 text-sm mt-2">{resetting ? 'Choose a new password to continue.' : 'Use your account to continue.'}</p>

        {!resetting && state === 'register' && (
          <div className="flex items-center mt-6 w-full bg-white border border-gray-300/80 h-12 rounded-full overflow-hidden pl-6 gap-2">
            <User2Icon size={16} color='#6B7280' />
            <input type="text" name="name" placeholder="Name" className="border-none outline-none ring-0" value={formData.name} onChange={handleChange} required />
          </div>
        )}

        {!resetting && <div className="flex items-center w-full mt-4 bg-white border border-gray-300/80 h-12 rounded-full overflow-hidden pl-6 gap-2">
          <Mail size={13} color='#6B7280' />
          <input type="email" name="email" placeholder="Email id" className="border-none outline-none ring-0" value={formData.email} onChange={handleChange} required />
        </div>}

        <div className="flex items-center mt-4 w-full bg-white border border-gray-300/80 h-12 rounded-full overflow-hidden pl-6 gap-2">
          <Lock size={13} color='#6B7280' />
          <input type="password" name="password" placeholder="Password" className="border-none outline-none ring-0" value={formData.password} onChange={handleChange} required />
        </div>

        {!resetting && state === 'login' && (
          <div className="mt-4 text-left text-green-500">
            <button className="text-sm" type="button" disabled={loading} onClick={sendRecoveryEmail}>Forgot password?</button>
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className={`${resetting ? 'mt-4 mb-8' : 'mt-2'} w-full h-11 rounded-full text-white bg-green-500 hover:opacity-90 transition-opacity disabled:opacity-60`}
        >
          {loading ? 'Please wait...' : heading}
        </button>

        {!resetting && <p className="text-gray-500 text-sm mt-3 mb-11">
          {state === "login" ? "Don't have an account?" : "Already have an account?"}
          {' '}
          <button type="button" onClick={toggleState} className="text-green-500 hover:underline">
            click here
          </button>
        </p>}
      </form>
    </div>
  )
}

export default Login
