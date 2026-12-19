import { useWaitingQueue } from '../useWaitingQueue'
import { Link, NavLink, Outlet } from 'react-router-dom'
import { ChatBubbleLeftRightIcon, ArrowRightStartOnRectangleIcon, LifebuoyIcon, UsersIcon, ShieldExclamationIcon } from '@heroicons/react/24/outline'

type AdminLayoutProps = {
  apiKey: string
  onLogout: () => void
}

export function AdminLayout({ apiKey, onLogout }: AdminLayoutProps) {
  const waiting = useWaitingQueue(apiKey).data?.length
  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[#F6F6F7] text-[#202223]">
      <header className="sticky top-0 z-10 shrink-0 bg-[#004C3F] shadow-md">
        <div className="mx-auto flex w-[95%] max-w-[1500px] flex-col gap-2 py-2.5 md:flex-row md:items-center md:justify-between">
          <Link to="/conversations" className="hidden no-underline md:block">
            <img
              src="/logo.png"
              alt="EzXports"
              className="w-24 rounded object-contain brightness-0 invert"
            />
          </Link>

          <nav className="flex w-full items-center justify-between gap-1 md:w-auto max-md:[&>*]:flex-col max-md:[&>*]:gap-1 max-md:[&>*]:px-1.5 max-md:[&>*]:py-0.5 max-md:[&>*]:text-[11px]">
            <NavLink
              to="/conversations"
              className={({ isActive }) =>
                `flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium no-underline transition ${isActive
                  ? 'bg-white/15 text-white'
                  : 'text-white/70 hover:bg-white/10 hover:text-white'
                }`
              }
            >
              <ChatBubbleLeftRightIcon className="h-4 w-4" />
              <span className="flex items-center gap-1">
                Inbox
                {waiting ? <span aria-label={`${waiting} awaiting agent`} className="rounded bg-white px-1.5 text-xs font-semibold tabular-nums text-[#004C3F]">{waiting}</span> : null}
              </span>
            </NavLink>
            <NavLink
              to="/tickets"
              className={({ isActive }) =>
                `flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium no-underline transition ${isActive
                  ? 'bg-white/15 text-white'
                  : 'text-white/70 hover:bg-white/10 hover:text-white'
                }`
              }
            >
              <LifebuoyIcon className="h-4 w-4" />
              Tickets
            </NavLink>
            <NavLink
              to="/users"
              className={({ isActive }) =>
                `flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium no-underline transition ${isActive
                  ? 'bg-white/15 text-white'
                  : 'text-white/70 hover:bg-white/10 hover:text-white'
                }`
              }
            >
              <UsersIcon className="h-4 w-4" />
              Users
            </NavLink>

            <NavLink to="/blocks" className={({ isActive }) => `flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium no-underline transition ${isActive ? 'bg-white/15 text-white' : 'text-white/70 hover:bg-white/10 hover:text-white'}`}>
              <ShieldExclamationIcon className="h-4 w-4" /> <span>Blocked<span className="hidden md:inline"> access</span></span>
            </NavLink>
            <div className="mx-1.5 hidden h-5 w-px bg-white/20 md:block" />

            <button
              type="button"
              className="flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-white/70 transition hover:bg-white/10 hover:text-white"
              onClick={onLogout}
              title="Logout"
              aria-label="Logout"
            >
              <ArrowRightStartOnRectangleIcon className="h-4 w-4" />
              Logout
            </button>
          </nav>
        </div>
      </header>

      <main className="mx-auto min-h-0 w-full max-w-[1500px] flex-1 overflow-y-auto md:w-[95%] md:py-4">
        <Outlet />
      </main>
    </div>
  )
}
