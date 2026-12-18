import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import {
  CheckCircle2,
  KeyRound,
  LoaderCircle,
  LogOut,
  Palette,
  ShieldCheck,
  Trash2,
  UserRound,
} from 'lucide-react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { AppearancePicker } from '../components/AccountControls'
import { Alert } from '../components/Common'
import { GoogleButton } from '../components/GoogleButton'
import { useGoogle } from '../services/google'
import { Field } from '../components/Fields'
import { ConfirmDelete, PageHeading } from '../components/WorkUI'
import { api, displayDate, message, sessionChannel } from '../services/api'
import { useWorkspace } from '../services/workspace'
import type { Account } from '../types'
import '../styles/settings.css'

const personal = z.object({
  name: z.string().trim().min(2, 'Enter at least two characters.').max(80),
  email: z.string().trim().email('Enter a valid email address.').max(254),
  save_evidence: z.boolean(),
})
const password = z
  .object({
    current_password: z.string().min(1, 'Enter your current password.').max(128),
    new_password: z.string().min(10, 'Use at least 10 characters.').max(128),
    confirm: z.string(),
  })
  .refine((v) => v.new_password === v.confirm, {
    path: ['confirm'],
    message: 'The passwords don’t match.',
  })
function Success({ text }: { text: string }) {
  return (
    <p className="success-message" role="status">
      <CheckCircle2 size={16} />
      {text}
    </p>
  )
}
function ProfileForm() {
  const { account, updateAccount } = useWorkspace()
  const [success, show] = useState(false)
  const { name, email, save_evidence } = account
  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<z.infer<typeof personal>>({
    resolver: zodResolver(personal),
    defaultValues: { name, email, save_evidence },
  })
  const save = handleSubmit(async (values) => {
    show(false)
    try {
      const updated = await api<Account>('/profile', 'PATCH', values)
      updateAccount(updated)
      sessionChannel?.postMessage('refresh')
      reset({ name: updated.name, email: updated.email, save_evidence: updated.save_evidence })
      show(true)
    } catch (err) {
      setError('root', { message: message(err) })
    }
  })
  return (
    <form className="panel padded settings-form" onSubmit={save} noValidate>
      <div>
        <div className="row">
          <UserRound />
          <h2>Account details</h2>
        </div>
        <p className="subtext">Member since {displayDate(account.created_at * 1000)}</p>
      </div>
      <Field label="Full name" autoComplete="name" error={errors.name?.message} {...register('name')} />
      <Field
        label="Email"
        type="email"
        readOnly={account.google_linked}
        hint={
          account.google_linked ? 'Your sign-in email stays fixed while Google is connected.' : undefined
        }
        autoComplete="email"
        error={errors.email?.message}
        {...register('email')}
      />
      <div className="privacy-control">
        <div className="row">
          <ShieldCheck />
          <h2>Evidence privacy</h2>
        </div>
        <label>
          <input type="checkbox" {...register('save_evidence')} />
          <span>Save short text excerpts</span>
        </label>
        <p>
          Saved reports include scores, skills and role details. We discard the original file after
          parsing. Excerpts can include personal details. Changes apply to future analyses only.
        </p>
      </div>
      {errors.root?.message && <Alert error={new Error(errors.root.message)} />}
      {success && !isDirty && <Success text="Profile and privacy preferences saved." />}
      <button className="btn primary self-start" disabled={isSubmitting || !isDirty}>
        {isSubmitting && <LoaderCircle className="spin" size={17} />}Save changes
      </button>
    </form>
  )
}
function SignInMethods() {
  const { account, updateAccount } = useWorkspace()
  const config = useGoogle()
  const [editing, edit] = useState(false)
  const [value, setValue] = useState('')
  const [working, setWorking] = useState(false)
  const [error, setError] = useState<unknown>()
  const [saved, show] = useState(false)
  function close() {
    edit(false)
    setValue('')
    setError(undefined)
  }
  function finish(next: Account) {
    updateAccount(next)
    sessionChannel?.postMessage('refresh')
    close()
    show(true)
  }
  async function disconnect() {
    setWorking(true)
    try {
      finish(await api<Account>('/auth/google/unlink', 'POST', { current_password: value }))
    } catch (e) {
      setError(e)
    } finally {
      setWorking(false)
    }
  }
  return (
    <section className="panel padded settings-form">
      <div className="row">
        <ShieldCheck />
        <h2>Sign-in methods</h2>
      </div>
      <p className="subtext">
        {account.email_login
          ? 'Email and password'
          : 'Google is your only sign-in method. Keep it connected to retain access.'}
      </p>
      <div className="method-status between">
        <strong>Google</strong>
        <span className={account.google_linked ? 'connected' : ''}>
          {account.google_linked
            ? 'Connected'
            : config.isPending
              ? 'Checking availability…'
              : config.data?.enabled
                ? 'Not connected'
                : 'Unavailable on this site'}
        </span>
      </div>
      {account.email_login &&
        (account.google_linked || config.data?.enabled) &&
        (!editing ? (
          <button
            className="btn secondary"
            onClick={() => {
              show(false)
              edit(true)
            }}
          >
            {account.google_linked ? 'Unlink Google' : 'Link Google'}
          </button>
        ) : (
          <>
            <p>
              {account.google_linked
                ? 'Confirm your password to unlink Google and sign out other sessions.'
                : 'Confirm your password, then choose the Google account with the same email.'}
            </p>
            <Field
              type="password"
              autoComplete="current-password"
              label="Confirm account password"
              maxLength={128}
              value={value}
              onChange={(event) => setValue(event.target.value)}
            />
            {account.google_linked ? (
              <button disabled={!value || working} className="btn danger" onClick={disconnect}>
                Confirm unlink
              </button>
            ) : (
              value && <GoogleButton linkPassword={value} onBusy={setWorking} onSuccess={finish} />
            )}
            <button className="btn ghost" disabled={working} onClick={close}>
              Cancel
            </button>
          </>
        ))}
      {!!error && <Alert error={error} />}
      {saved && <Success text="Sign-in methods updated." />}
    </section>
  )
}
function PasswordForm() {
  const [success, show] = useState(false)
  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<z.infer<typeof password>>({
    resolver: zodResolver(password),
    defaultValues: { current_password: '', new_password: '', confirm: '' },
  })
  const save = handleSubmit(async ({ current_password, new_password }) => {
    show(false)
    try {
      await api('/profile/password', 'POST', { current_password, new_password })
      reset()
      show(true)
    } catch (err) {
      setError('root', { message: message(err) })
    }
  })
  return (
    <form noValidate className="panel padded settings-form" onSubmit={save}>
      <div>
        <div className="row">
          <KeyRound />
          <h2>Change password</h2>
        </div>
        <p className="subtext">Updating your password signs out your other sessions.</p>
      </div>
      <Field
        label="Current password"
        type="password"
        autoComplete="current-password"
        error={errors.current_password?.message}
        {...register('current_password')}
      />
      <Field
        label="New password"
        type="password"
        autoComplete="new-password"
        hint="Choose a unique passphrase of 10–128 characters."
        error={errors.new_password?.message}
        {...register('new_password')}
      />
      <Field
        label="Confirm new password"
        type="password"
        autoComplete="new-password"
        error={errors.confirm?.message}
        {...register('confirm')}
      />
      {errors.root?.message && <Alert error={new Error(errors.root.message)} />}
      {success && !isDirty && <Success text="Password updated. Other sessions have been signed out." />}
      <button className="btn secondary self-start" disabled={isSubmitting}>
        {isSubmitting && <LoaderCircle className="spin" size={17} />}Update password
      </button>
    </form>
  )
}
export default function Settings() {
  const { account, logout, setDraft } = useWorkspace()
  const cache = useQueryClient()
  const [confirm, open] = useState(false)
  const [removed, done] = useState(false)
  const [error, setError] = useState<unknown>()
  async function remove() {
    await api('/analyses?confirm=true', 'DELETE')
    setDraft(null)
    cache.removeQueries({ queryKey: ['account'] })
    done(true)
  }
  return (
    <>
      <PageHeading title="Settings" subtitle="Manage your profile, appearance and saved data.">
        <button type="button" className="btn secondary" onClick={() => void logout().catch(setError)}>
          <LogOut size={17} />
          Log out
        </button>
      </PageHeading>
      <div className="stack settings">
        {!!error && <Alert error={error} />}
        <div className="content-grid">
          <div className="stack">
            <ProfileForm />
            <section className="panel padded between">
              <div>
                <div className="row">
                  <Palette />
                  <h2>Appearance</h2>
                </div>
                <p className="subtext">Sync light, dark or system mode across your account.</p>
              </div>
              <AppearancePicker label />
            </section>
          </div>
          <div className="stack">
            <SignInMethods />
            {account.email_login && <PasswordForm />}
          </div>
        </div>
        <section className="panel padded between">
          <div>
            <div className="row">
              <Trash2 />
              <h2>Delete saved analyses</h2>
            </div>
            <p className="subtext">
              Remove all reports, excerpts, favorites and related roadmap steps. Your account stays
              active.
            </p>
            {removed && <Success text="Your saved history is empty." />}
          </div>
          <button type="button" className="btn secondary delete-all" onClick={() => open(true)}>
            Delete all analyses
          </button>
        </section>
      </div>
      {confirm && (
        <ConfirmDelete
          title="Delete all analyses?"
          description="This permanently removes every report and all saved evidence from your account. This action cannot be undone."
          action={remove}
          close={() => open(false)}
        />
      )}
    </>
  )
}
