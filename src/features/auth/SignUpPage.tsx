import { useState, FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Button, Input } from '@/components/ui'
import { useAuth } from '@/hooks'
import { getAuthErrorMessage } from '@/lib/authErrors'
import { toast } from '@/components/ui/Toast'

export default function SignUpPage() {
  const navigate = useNavigate()
  const { signUp, signInWithGoogle } = useAuth()
  const [loading, setLoading] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    company: '',
  })

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    
    if (formData.password.length < 8) {
      toast.error('Password must be at least 8 characters')
      return
    }
    
    setLoading(true)

    try {
      await signUp(formData.email, formData.password, formData.name, formData.company)
      toast.success('Account created! Setting up your workspace...')
      navigate('/onboarding')
    } catch (error) {
      console.error('Sign up error:', error)
      toast.error(getAuthErrorMessage(error, 'sign up'))
    } finally {
      setLoading(false)
    }
  }

  const handleGoogleSignUp = async () => {
    setLoading(true)
    try {
      await signInWithGoogle()
      toast.success('Account created!')
      navigate('/onboarding')
    } catch (error) {
      console.error('Google sign up error:', error)
      toast.error(getAuthErrorMessage(error, 'sign up'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-background flex">
      {/* Left Panel - Editorial Content (55%) */}
      <div className="hidden lg:flex lg:w-[55%] bg-background relative p-14 xl:p-20 flex-col justify-between border-r border-border">
        {/* Background Pattern */}
        <div className="absolute inset-0 bg-grid-dots pointer-events-none opacity-40"></div>
        <div className="absolute top-0 right-0 w-96 h-96 bg-gradient-to-b from-primary/[0.03] to-transparent pointer-events-none rounded-full blur-3xl"></div>

        <div className="relative z-10 max-w-xl">
          {/* Badge */}
          <div className="inline-flex items-center gap-2 text-label-sm font-mono uppercase text-primary font-medium mb-6 bg-primary/5 px-3 py-1 rounded border border-primary/20">
            <span className="w-1.5 h-1.5 rounded-full bg-primary"></span>
            Enterprise Intelligence Platform
          </div>

          {/* Headline */}
          <h1 className="font-newsreader text-5xl xl:text-[3.5rem] leading-tight text-ink tracking-tight mb-5">
            Start making better<br />
            <span className="italic font-normal text-slate">competitive decisions.</span>
          </h1>

          <p className="text-body-lg text-slate leading-relaxed max-w-lg mb-8">
            Create a workspace to explore market topics, compare competitors, and organize research in one place.
          </p>

          {/* Workspace capabilities */}
          <div className="grid grid-cols-3 gap-3 border-y border-border py-4 mb-8 max-w-md">
            <div>
              <div className="text-label-sm font-mono text-slate uppercase">Configure</div>
              <div className="text-body-sm font-semibold text-ink mt-1">Workspace</div>
            </div>
            <div className="border-l border-border pl-3">
              <div className="text-label-sm font-mono text-slate uppercase">Explore</div>
              <div className="text-body-sm font-semibold text-ink mt-1">Market topics</div>
            </div>
            <div className="border-l border-border pl-3">
              <div className="text-label-sm font-mono text-slate uppercase">Organize</div>
              <div className="text-body-sm font-semibold text-primary mt-1">Research</div>
            </div>
          </div>
        </div>

        {/* Bottom Features List */}
        <div className="relative z-10 pt-6 mt-6 border-t border-border/60 max-w-xl">
          <div className="grid grid-cols-2 gap-4">
            <div className="flex items-start gap-2">
              <span className="material-symbols-outlined text-primary text-[20px] mt-0.5">check_circle</span>
              <div>
                <p className="text-body-sm font-medium text-ink">Competitor comparisons</p>
                <p className="text-label-sm text-slate">Track sourced public-news coverage for your workspace</p>
              </div>
            </div>
            <div className="flex items-start gap-2">
              <span className="material-symbols-outlined text-primary text-[20px] mt-0.5">check_circle</span>
              <div>
                <p className="text-body-sm font-medium text-ink">Editorial drafting preview</p>
                <p className="text-label-sm text-slate">Build a draft from workspace context</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Right Panel - Sign Up Form (45%) */}
      <div className="w-full lg:w-[45%] bg-white p-8 sm:p-12 lg:p-14 xl:p-18 flex flex-col justify-center">
        <div className="max-w-[420px] w-full mx-auto">
          {/* Header */}
          <div className="mb-8">
            <div className="flex items-center justify-between mb-2">
              <span className="text-label-sm font-mono text-slate uppercase">Create Account</span>
            </div>
            <h2 className="text-headline-md font-semibold text-ink">
              Create your account
            </h2>
            <p className="text-body-md text-slate mt-1.5">
              Start your competitive intelligence journey today.
            </p>
          </div>

          {/* Social Sign Up */}
          <div className="mb-6">
            <Button
              variant="secondary"
              onClick={handleGoogleSignUp}
              disabled={loading}
              className="w-full text-body-sm"
            >
              <svg className="w-4 h-4 mr-2" viewBox="0 0 24 24">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/>
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/>
              </svg>
              Google
            </Button>
          </div>

          {/* Divider */}
          <div className="relative flex items-center justify-center mb-6">
            <div className="border-t border-border w-full"></div>
            <span className="bg-white px-3 text-label-sm font-mono text-slate uppercase">
              or sign up with email
            </span>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="name" className="block text-body-sm font-medium text-ink mb-1.5">
                Full Name
              </label>
              <Input
                id="name"
                type="text"
                placeholder="Elena Vance"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                required
              />
            </div>

            <div>
              <label htmlFor="email" className="block text-body-sm font-medium text-ink mb-1.5">
                Work Email Address
              </label>
              <Input
                id="email"
                type="email"
                placeholder="elena.vance@company.com"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                required
              />
            </div>

            <div>
              <label htmlFor="company" className="block text-body-sm font-medium text-ink mb-1.5">
                Company Name
              </label>
              <Input
                id="company"
                type="text"
                placeholder="Vektor Global"
                value={formData.company}
                onChange={(e) => setFormData({ ...formData, company: e.target.value })}
                required
              />
            </div>

            <div>
              <label htmlFor="password" className="block text-body-sm font-medium text-ink mb-1.5">
                Password
              </label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="••••••••••••"
                  value={formData.password}
                  onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                  required
                  className="pr-11"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate hover:text-ink"
                >
                  <span className="material-symbols-outlined text-[18px]">
                    {showPassword ? 'visibility_off' : 'visibility'}
                  </span>
                </button>
              </div>
              <p className="text-label-sm text-slate mt-1">At least 8 characters</p>
            </div>

            <Button
              type="submit"
              variant="primary"
              className="w-full"
              disabled={loading}
            >
              {loading ? 'Creating account...' : 'Create Account'}
            </Button>
          </form>

          {/* Footer */}
          <div className="mt-6 text-center text-body-sm text-slate">
            Already have an account?{' '}
            <Link to="/login" className="text-primary font-medium hover:underline">
              Sign In
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}
