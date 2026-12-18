import { useState } from 'react'
import { ArrowRight, Menu, X } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { useSession } from '../services/api'
import { Brand, ThemeButton } from './Brand'

const links = [
  ['Product', '/#product'],
  ['Features', '/#features'],
  ['How it works', '/#how-it-works'],
  ['Methodology', '/methodology'],
]
export function PublicNav() {
  const { data: user } = useSession()
  const [menu, setMenu] = useState(false)
  const location = useLocation()
  const close = () => setMenu(false)
  return (
    <header
      className="public-header"
      onKeyDown={(e) => {
        if (e.key === 'Escape') close()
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
              Log in
            </Link>
          )}
        </nav>
        <div className="nav-actions">
          <ThemeButton />
          {!user && (
            <Link className="nav-login" to="/login">
              Log in
            </Link>
          )}
          <Link to={user ? '/dashboard' : '/register'} className="btn primary">
            {user ? 'Dashboard' : 'Get started'}
            <ArrowRight size={16} />
          </Link>
          <button
            type="button"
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
