import { useState, useRef } from 'react'
import { ArrowRight, Menu, X } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { useSession } from '../services/api'
import { Brand, ThemeButton } from './Brand'

const links = [
  ['Product', '/#product'],
  ['How it works', '/#how-it-works'],
  ['Features', '/#features'],
  ['Methodology', '/methodology'],
  ['Guest vs Account', '/#access'],
]
export function PublicNav() {
  const { data: user } = useSession()
  const [menu, setMenu] = useState(false)
  const location = useLocation()
  const trigger = useRef<HTMLButtonElement>(null)
  const close = () => setMenu(false)
  return (
    <header
      className="public-header"
      onKeyDown={(e) => {
        if (e.key === 'Escape' && menu) {
          close()
          trigger.current?.focus()
        }
      }}
    >
      <a className="skip-link" href="#content">
        Skip to content
      </a>
      <div className="public-width public-nav">
        <Brand onClick={close} />
        <nav aria-label="Main" id="site-nav" className={menu ? 'open' : ''}>
          {links.map(([title, href]) => (
            <Link
              key={href}
              onClick={close}
              aria-current={
                location.pathname === '/methodology' && href === location.pathname ? 'page' : undefined
              }
              to={href}
            >
              {title}
            </Link>
          ))}
          {!user && (
            <Link className="menu-login" onClick={close} to="/login">
              Sign in
            </Link>
          )}
        </nav>
        <div className="nav-actions">
          <ThemeButton />
          {!user && (
            <Link className="nav-login" to="/login">
              Sign in
            </Link>
          )}
          <Link to={user ? '/dashboard' : '/guest/analyze'} className="btn primary">
            {user ? (
              'Dashboard'
            ) : (
              <>
                Analyze<span> Resume</span>
              </>
            )}
            <ArrowRight size={16} />
          </Link>
          <button
            type="button"
            ref={trigger}
            className="icon-btn menu-toggle"
            aria-controls="site-nav"
            aria-label={menu ? 'Close menu' : 'Open menu'}
            aria-expanded={menu}
            onClick={() => setMenu(!menu)}
          >
            {menu ? <X size={23} /> : <Menu size={23} />}
          </button>
        </div>
      </div>
    </header>
  )
}

export function PublicFooter() {
  return (
    <footer className="public-footer">
      <div className="public-width">
        <div>
          <Brand />
          <p>Explainable resume and job matching.</p>
        </div>
        <nav aria-label="Footer">
          {links.map(([title, href]) => (
            <Link key={href} to={href}>
              {title}
            </Link>
          ))}
          <Link to="/#faq">FAQ</Link>
        </nav>
        <div className="footer-last">
          <span>© {new Date().getFullYear()} SkillMatch AI</span>
          <span>Compatibility estimates for personal guidance.</span>
        </div>
      </div>
    </footer>
  )
}
