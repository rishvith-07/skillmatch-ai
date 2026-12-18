import { onSignIn } from '../services/guest'
import { useState } from 'react'
import { GoogleButton } from '../components/GoogleButton'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { ArrowRight, LoaderCircle, ShieldCheck } from 'lucide-react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { Brand, ThemeButton } from '../components/Brand'
import { Alert, Loader, ScoreRing, Tag } from '../components/Common'
import { Field } from '../components/Fields'
import { Waves } from '../components/Waves'
import { api, message, sessionChannel, useDemo, useSession } from '../services/api'
import type { Account } from '../types'
import '../styles/auth.css'

const fields = z.object({
  name: z.string().trim().max(80).optional(),
  email: z.string().trim().max(254).email('Enter a valid email address.'),
  password: z.string().min(1, 'Enter your password.').max(128, 'Use 128 characters or fewer.'),
  confirm: z.string().optional(),
})
const registration = fields.superRefine(({ name, password, confirm }, ctx) => {
  if (!name || name.length < 2)
    ctx.addIssue({ code: 'custom', path: ['name'], message: 'Enter at least two characters.' })
  if (password.length < 10)
    ctx.addIssue({ code: 'custom', path: ['password'], message: 'Use at least 10 characters.' })
  if (password !== confirm)
    ctx.addIssue({ code: 'custom', path: ['confirm'], message: 'The passwords don’t match.' })
})
function Showcase() {
  const demo = useDemo()
  const example = demo.data?.examples[0]
  return (
    <aside className="auth-art">
      <Waves />
      <div>
        <h2>
          See the story behind
          <br />
          your match.
        </h2>
        <p>Identify the skills you have and the ones worth building next.</p>
        {example ? (
          <div className="auth-sample panel">
            <div className="between">
              <h3>{example.job.role}</h3>
              <span className="demo-label">
                <span />
                Demo
              </span>
            </div>
            <div className="auth-score">
              <ScoreRing score={example.result.score} diameter={132} />
              <div>
                <strong>{example.result.interpretation}</strong>
                <p>
                  {example.result.skills.filter((s) => s.matched).length} of{' '}
                  {example.result.skills.length} job skills found
                </p>
              </div>
            </div>
            <div className="tag-list">
              {example.result.skills
                .filter((s) => s.matched)
                .slice(0, 3)
                .map((s) => (
                  <Tag key={s.name} name={s.name} />
                ))}
              {example.result.skills
                .filter((s) => !s.matched)
                .slice(0, 1)
                .map((s) => (
                  <Tag key={s.name} name={s.name} matched={false} />
                ))}
            </div>
          </div>
        ) : demo.isPending ? (
          <Loader compact text="Loading example…" />
        ) : null}
        <div className="auth-private">
          <ShieldCheck size={17} /> Local AI processing · No external AI services
        </div>
      </div>
    </aside>
  )
}
export default function Auth({ signup = false }: { signup?: boolean }) {
  const client = useQueryClient()
  const [verifying, setVerifying] = useState(false)
  const session = useSession()
  const navigate = useNavigate()
  const location = useLocation()
  const from = location.state?.from
  const destination =
    typeof from === 'string' &&
    /^\/(dashboard|analyze|results|compare|history|settings|skills|models|roadmap|favorites|save-guest)(\/|\?|$)/.test(
      from,
    )
      ? from
      : '/dashboard'
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
    setError,
  } = useForm<z.infer<typeof fields>>({ resolver: zodResolver(signup ? registration : fields) })
  if (session.data) return <Navigate to={destination} replace />
  async function finish(data: Account) {
    await client.cancelQueries({ queryKey: ['session'] })
    onSignIn(data, destination)
    client.removeQueries({ queryKey: ['account'] })
    client.setQueryData(['session'], data)
    sessionChannel?.postMessage('refresh')
    navigate(destination, { replace: true })
  }
  const submit = handleSubmit(async ({ name, email, password }) => {
    try {
      const data = await api<Account>(signup ? '/auth/register' : '/auth/login', 'POST', {
        name: signup ? name : undefined,
        email,
        password,
      })
      await finish(data)
    } catch (error) {
      setError('root', { message: message(error) })
    }
  })
  return (
    <main className="auth-page">
      <div className="auth-form-side">
        <div className="between">
          <Brand />
          <ThemeButton />
        </div>
        <div className="auth-content">
          <h1>{signup ? 'Create your account' : 'Welcome back'}</h1>
          <p>
            {signup
              ? 'Start comparing your resume with the roles you want.'
              : 'Log in to review your matches and continue your search.'}
          </p>
          <GoogleButton onSuccess={finish} onBusy={setVerifying} />
          <form noValidate onSubmit={submit}>
            {signup && (
              <Field
                label="Full name"
                autoComplete="name"
                placeholder="Your full name"
                error={errors.name?.message}
                {...register('name')}
              />
            )}
            <Field
              label="Email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              error={errors.email?.message}
              {...register('email')}
            />
            <Field
              label="Password"
              type="password"
              autoComplete={signup ? 'new-password' : 'current-password'}
              placeholder={signup ? 'Create a password' : 'Enter your password'}
              error={errors.password?.message}
              {...register('password')}
              hint={signup ? 'Use 10–128 characters. A long, unique passphrase works well.' : undefined}
            />
            {signup && (
              <Field
                label="Confirm password"
                type="password"
                autoComplete="new-password"
                placeholder="Repeat your password"
                error={errors.confirm?.message}
                {...register('confirm')}
              />
            )}
            {errors.root?.message && <Alert error={new Error(errors.root.message)} />}
            <button className="btn primary large" disabled={isSubmitting || verifying}>
              {isSubmitting ? (
                <>
                  <LoaderCircle size={18} className="spin" />
                  {signup ? 'Creating account…' : 'Logging in…'}
                </>
              ) : (
                <>
                  {signup ? 'Create account' : 'Log in'} <ArrowRight size={18} />
                </>
              )}
            </button>
          </form>
          <div>
            {signup ? 'Already have an account?' : 'New to SkillMatch AI?'}{' '}
            <Link className="link" state={location.state} to={signup ? '/login' : '/register'}>
              {signup ? 'Log in' : 'Create an account'}
            </Link>
          </div>
        </div>
        <Link to="/methodology#privacy" className="auth-privacy">
          How we handle your data <ArrowRight size={14} />
        </Link>
      </div>
      <Showcase />
    </main>
  )
}
