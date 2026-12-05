import { Link } from 'react-router'
import { AppHeader } from '../components/AppHeader'

export const HomePage = () => {
  return (
    <>
      <AppHeader
        label="Disaster Watch"
        links={[
          { to: '/admin/login', label: 'Admin' },
          { to: '/citizen', label: 'Citizen' },
        ]}
      />
      <main className="mx-auto max-w-3xl px-5 pb-16 pt-16 lg:pt-12">
        <h1 className="font-display text-3xl font-bold leading-tight lg:text-4xl">
          What's happening in Nepal, India and China
        </h1>
        <p className="mt-2 max-w-[60ch] text-muted">
          Recent disasters that were checked against more than one news source.
          These are the updates sent by email.
        </p>
        <div className="mt-6 flex gap-6 text-sm">
          <Link
            to="/admin/login"
            className="rounded bg-accent px-5 py-2.5 font-semibold text-accent-ink"
          >
            Open Admin Dashboard
          </Link>
          <Link
            to="/citizen"
            className="rounded border border-line px-5 py-2.5 font-medium hover:bg-surface"
          >
            View Citizen Page
          </Link>
        </div>
      </main>
    </>
  )
}
