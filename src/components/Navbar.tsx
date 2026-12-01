import React, { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Menu, X, UserCheck, LogOut, LayoutDashboard } from 'lucide-react';
import { hasStaffPanelAccess } from '../services/ckcService';
import { DEFAULT_SITE_CMS_CONFIG } from '../data/cmsDefaults';
import { CkcLogo } from './Logo';
import { ThemeToggle } from './ThemeToggle';
import { AuthSession, SiteCmsConfig } from '../types/ckc';

interface NavbarProps {
  session: AuthSession | null;
  siteConfig?: SiteCmsConfig;
  onOpenAuth: (mode: 'signin' | 'register') => void;
  onOpenAdminPanel: () => void;
  onOpenPlayerPortal: () => void;
  onSignOut: () => void;
}

/** Map CMS navigation hrefs to router paths */
function hrefToPath(href: string): string {
  if (href.startsWith('#')) {
    const section = href.slice(1); // e.g. "tournaments"
    if (section === 'home' || section === '') return '/';
    return `/${section}`;
  }
  return href;
}

export const Navbar: React.FC<NavbarProps> = ({
  session,
  siteConfig = DEFAULT_SITE_CMS_CONFIG,
  onOpenAuth,
  onOpenAdminPanel,
  onOpenPlayerPortal,
  onSignOut,
}) => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const canOpenPanel = hasStaffPanelAccess(session?.user);
  const navLinks = siteConfig.navigation.filter((item) => item.visible);

  return (
    <header className="sticky top-0 z-50 border-b border-white/12 bg-black/75 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
        {/* Brand */}
        <Link
          to="/"
          className="group flex items-center gap-3 focus:outline-none"
          aria-label="Chess Knight Club Home"
        >
          <CkcLogo size="md" />
          <div className="leading-tight">
            <span className="block font-display text-base font-bold tracking-tight text-white transition-opacity group-hover:opacity-80 sm:text-lg">
              {siteConfig.branding.clubName}
            </span>
            <span className="block font-mono-id text-[10px] uppercase tracking-[0.18em] text-zinc-400">
              chessknightclub.in
            </span>
          </div>
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden items-center gap-1 lg:flex" aria-label="Primary Navigation">
          {navLinks.map((link) => {
            const path = hrefToPath(link.href);
            return (
              <NavLink
                key={link.href}
                to={path}
                end={path === '/'}
                className={({ isActive }) =>
                  `rounded-lg px-3 py-2 text-xs font-medium transition-colors hover:bg-white/10 hover:text-white ${
                    isActive ? 'text-white bg-white/10' : 'text-zinc-300'
                  }`
                }
              >
                {link.label}
              </NavLink>
            );
          })}
        </nav>

        {/* Desktop Auth / CTA */}
        <div className="hidden items-center gap-2.5 lg:flex">
          <ThemeToggle />
          {session ? (
            <div className="flex items-center gap-2">
              {canOpenPanel && (
                <button
                  type="button"
                  onClick={onOpenAdminPanel}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3.5 py-2 text-xs font-bold text-black transition-opacity hover:opacity-90"
                >
                  <LayoutDashboard className="h-3.5 w-3.5" />
                  {session.user.role === 'admin' ? 'Admin Panel' : 'Member Panel'}
                </button>
              )}
              <button
                type="button"
                onClick={onOpenPlayerPortal}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition-opacity hover:opacity-90 ${
                  canOpenPanel
                    ? 'border border-white/25 bg-white/10 text-white'
                    : 'bg-white text-black'
                }`}
              >
                <LayoutDashboard className="h-3.5 w-3.5" />
                Player Portal
              </button>
              <div className="flex items-center gap-2 rounded-lg border border-white/15 bg-white/[0.06] px-3 py-1.5 backdrop-blur-md">
                <UserCheck className="h-4 w-4 text-white" />
                <div className="text-left leading-tight">
                  <p className="text-xs font-semibold text-white">{session.user.fullName}</p>
                  <p className="font-mono-id text-[10px] text-zinc-300">{session.user.ckcPlayerId}</p>
                </div>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="ml-1 rounded p-1 text-zinc-400 hover:bg-white/10 hover:text-white"
                  title="Sign out"
                  aria-label="Sign out"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ) : (
            <>
              <button
                type="button"
                onClick={() => onOpenAuth('signin')}
                className="rounded-lg border border-white/20 bg-white/[0.06] px-4 py-2 text-xs font-semibold text-white backdrop-blur-md transition-colors hover:border-white/45 hover:bg-white/12"
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => onOpenAuth('register')}
                className="rounded-lg bg-white px-5 py-2.5 text-xs font-bold text-black transition-opacity hover:opacity-90"
              >
                Register
              </button>
            </>
          )}
        </div>

        {/* Mobile Theme + Menu Toggle */}
        <div className="flex items-center gap-2 lg:hidden">
          <ThemeToggle compact />
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex items-center justify-center rounded-lg border border-white/20 bg-white/[0.06] p-2 text-white"
            aria-expanded={mobileOpen}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="border-t border-white/12 bg-black/80 px-4 py-4 backdrop-blur-2xl lg:hidden">
          <nav className="flex flex-col space-y-1" aria-label="Mobile Navigation">
            {navLinks.map((link) => {
              const path = hrefToPath(link.href);
              return (
                <NavLink
                  key={link.href}
                  to={path}
                  end={path === '/'}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) =>
                    `rounded-lg px-3 py-2.5 text-sm font-medium hover:bg-white/10 hover:text-white ${
                      isActive ? 'text-white bg-white/10' : 'text-zinc-300'
                    }`
                  }
                >
                  {link.label}
                </NavLink>
              );
            })}
          </nav>

          <div className="mt-4 space-y-2.5 border-t border-white/12 pt-4">
            {session ? (
              <>
                {canOpenPanel && (
                  <button
                    type="button"
                    onClick={() => { setMobileOpen(false); onOpenAdminPanel(); }}
                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-white py-2.5 text-xs font-bold text-black"
                  >
                    <LayoutDashboard className="h-4 w-4" />
                    {session.user.role === 'admin' ? 'Open Admin Panel' : 'Open Member Panel'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => { setMobileOpen(false); onOpenPlayerPortal(); }}
                  className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/25 bg-white/10 py-2.5 text-xs font-bold text-white"
                >
                  <LayoutDashboard className="h-4 w-4" />
                  Open Player Portal
                </button>
                <div className="flex items-center justify-between rounded-lg border border-white/15 bg-white/[0.06] p-3">
                  <div>
                    <p className="text-sm font-semibold text-white">{session.user.fullName}</p>
                    <p className="font-mono-id text-xs text-zinc-300">{session.user.ckcPlayerId}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => { onSignOut(); setMobileOpen(false); }}
                    className="rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-medium text-white"
                  >
                    Sign Out
                  </button>
                </div>
              </>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => { setMobileOpen(false); onOpenAuth('signin'); }}
                  className="rounded-lg border border-white/20 bg-white/[0.06] py-2.5 text-xs font-semibold text-white"
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => { setMobileOpen(false); onOpenAuth('register'); }}
                  className="rounded-lg bg-white py-2.5 text-xs font-bold text-black"
                >
                  Register
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
};
