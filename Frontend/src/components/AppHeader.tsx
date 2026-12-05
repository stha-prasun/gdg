import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { CrestMark, MoonIcon, SunIcon } from './Icons'

export interface AppHeaderProps {
  label?: string
  links?: { to: string; label: string; onClick?: () => void }[]
}

const getInitialDark = () => {
  if (typeof window === 'undefined') return false
  const explicit = document.documentElement.getAttribute('data-theme')
  if (explicit === 'dark') return true
  if (explicit === 'light') return false
  return window.matchMedia('(prefers-color-scheme: dark)').matches
}

export const AppHeader = ({ label = 'Admin', links = [] }: AppHeaderProps) => {
  const [dark, setDark] = useState(getInitialDark)

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = () => {
      if (!document.documentElement.getAttribute('data-theme')) {
        setDark(mq.matches)
      }
    }
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  const toggleTheme = () => {
    const next = !dark
    setDark(next)
    document.documentElement.setAttribute('data-theme', next ? 'dark' : 'light')
  }

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-surface/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-5 py-3 sm:px-8">
        <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
          <Link
            to="/"
            className="flex shrink-0 items-center gap-2.5 no-underline"
          >
            <CrestMark className="h-7 w-7 shrink-0" />
            <span className="whitespace-nowrap font-display text-lg font-bold tracking-tight text-ink sm:text-xl">
              Disaster Watch
            </span>
          </Link>
          <span className="hidden shrink-0 rounded-full border border-line bg-paper px-2.5 py-0.5 text-xs font-medium text-muted sm:inline-flex">
            {label}
          </span>
        </div>

        <nav
          className="flex shrink-0 items-center gap-3 sm:gap-5"
          aria-label="Primary"
        >
          {links.map((l) =>
            l.to.startsWith('#') ? (
              <a
                key={l.to}
                href={l.to}
                onClick={l.onClick}
                className="hidden whitespace-nowrap text-sm font-medium text-muted transition hover:text-ink md:inline-block"
              >
                {l.label}
              </a>
            ) : (
              <Link
                key={l.to}
                to={l.to}
                onClick={l.onClick}
                className="whitespace-nowrap text-sm font-medium text-ink underline decoration-line transition hover:text-accent hover:decoration-accent"
              >
                {l.label}
              </Link>
            ),
          )}

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
            title={dark ? 'Light mode' : 'Dark mode'}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-line bg-paper text-muted transition hover:border-ink/30 hover:text-ink"
          >
            {dark ? (
              <SunIcon className="h-4 w-4" />
            ) : (
              <MoonIcon className="h-4 w-4" />
            )}
          </button>
        </nav>
      </div>
    </header>
  )
}
