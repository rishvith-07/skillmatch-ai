import { useId, useState, type ComponentProps, type ReactNode } from 'react'
import { Eye, EyeOff } from 'lucide-react'

export function Field({
  label,
  error,
  hint,
  type = 'text',
  ...props
}: ComponentProps<'input'> & { label: string; error?: string; hint?: ReactNode }) {
  const id = useId()
  const [visible, reveal] = useState(false)
  const password = type === 'password'
  return (
    <div className="form-field">
      <label htmlFor={id}>{label}</label>
      <div className={'input-wrap ' + (password ? 'password' : '')}>
        <input
          {...props}
          id={id}
          type={password && visible ? 'text' : type}
          className="control"
          aria-invalid={!!error}
          aria-describedby={error || hint ? id + '-info' : undefined}
        />
        {password && (
          <button
            type="button"
            className="icon-btn"
            aria-label={(visible ? 'Hide ' : 'Show ') + label.toLowerCase()}
            aria-pressed={visible}
            onClick={() => reveal(!visible)}
          >
            {visible ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        )}
      </div>
      {error ? (
        <span role="alert" id={id + '-info'} className="field-error">
          {error}
        </span>
      ) : hint ? (
        <span className="hint" id={id + '-info'}>
          {hint}
        </span>
      ) : null}
    </div>
  )
}
