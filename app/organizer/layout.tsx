'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';

export default function OrganizerLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const isLogin = pathname === '/organizer';

  async function handleLogout() {
    await fetch('/api/auth', { method: 'DELETE' });
    router.push('/organizer');
  }

  if (isLogin) return <>{children}</>;

  return (
    <div className="min-h-screen bg-rally-cream">
      <nav className="bg-white border-b border-rally-teal/10">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-8">
            <Link
              href="/organizer/dashboard"
              className="text-rally-teal font-sans font-bold tracking-[0.2em] uppercase text-lg"
            >
              RALLY
            </Link>
            <div className="flex gap-1">
              <NavLink href="/organizer/dashboard" active={pathname === '/organizer/dashboard'}>
                Dashboard
              </NavLink>
              <NavLink href="/organizer/players" active={pathname === '/organizer/players'}>
                Players
              </NavLink>
              <NavLink href="/leaderboard" active={false}>
                Leaderboard ↗
              </NavLink>
            </div>
          </div>
          <button
            onClick={handleLogout}
            className="text-sm text-rally-teal/50 hover:text-rally-teal transition-colors tracking-wide"
          >
            Sign out
          </button>
        </div>
      </nav>
      <main className="max-w-6xl mx-auto px-4 py-8">{children}</main>
    </div>
  );
}

function NavLink({
  href,
  active,
  children,
}: {
  href: string;
  active: boolean;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className={[
        'px-3 py-1.5 rounded text-sm font-medium tracking-wide transition-colors',
        active
          ? 'bg-rally-teal text-white'
          : 'text-rally-teal/70 hover:text-rally-teal hover:bg-rally-teal/5',
      ].join(' ')}
    >
      {children}
    </Link>
  );
}
