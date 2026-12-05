import { Link } from 'react-router'

export interface AppHeaderProps {
  label?: string
  links?: { to: string; label: string; onClick?: () => void }[]
}

export const AppHeader = ({ label = 'Admin', links = [] }: AppHeaderProps) => {
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-surface">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 lg:px-6">
        <div className="flex items-baseline gap-3">
          <span className="font-display text-xl font-bold tracking-tight">
            Disaster Watch
          </span>
          <span className="text-sm text-muted">{label}</span>
        </div>
        <nav className="flex items-center gap-4">
          {links.map((l) => (
            <Link
              key={l.to}
              to={l.to}
              onClick={l.onClick}
              className="text-sm font-medium underline hover:text-accent"
            >
              {l.label}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  )
}
