'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import GlobalSearch from '@/components/GlobalSearch';
import { APP_NAME } from '@/config';
import {
  LayoutDashboard, Users, CalendarCheck, CalendarDays, MessageCircle, ListChecks,
  Footprints, UserCheck, ShieldCheck, Menu, X, LogOut, ChevronDown, UserCog, Monitor,
  BarChart3, ScrollText, UserPlus, Award, DatabaseBackup, Mail, Link2, Home,
  Printer, Church, Flame, Settings, Route,
} from 'lucide-react';

interface NavProps {
  user: { name: string; email: string; role: string };
}

interface NavItem {
  href: string;
  label: string;
  icon: React.ElementType;
  adminOnly?: boolean;
}
interface NavSection {
  id: string;
  label: string;
  icon: React.ElementType;
  /** Section highlights when the path starts with any of these */
  match: string[];
  items: NavItem[];
}

/** One plain link, then five grouped sections. */
const DASHBOARD: NavItem = { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard };

const SECTIONS: NavSection[] = [
  {
    id: 'people', label: 'People', icon: Users,
    match: ['/students', '/families', '/admin/leaders'],
    items: [
      { href: '/students', label: 'Students', icon: Users },
      { href: '/families', label: 'Families', icon: Home },
      { href: '/admin/leaders', label: 'Catechists', icon: UserCheck, adminOnly: true },
    ],
  },
  {
    id: 'gatherings', label: 'Gatherings', icon: CalendarCheck,
    match: ['/attendance', '/events', '/checklists'],
    items: [
      { href: '/attendance', label: 'Take Attendance', icon: CalendarCheck },
      { href: '/events', label: 'Events', icon: CalendarDays },
      { href: '/checklists', label: 'Checklists', icon: ListChecks },
    ],
  },
  {
    id: 'discipleship', label: 'Discipleship', icon: Route,
    match: ['/moments', '/path', '/service'],
    items: [
      { href: '/moments', label: 'Ministry Moments', icon: MessageCircle },
      { href: '/path', label: 'Path of Discipleship', icon: Footprints },
      { href: '/service', label: 'Service Points', icon: Award },
    ],
  },
  {
    id: 'reports', label: 'Reports', icon: BarChart3,
    match: ['/reports', '/print'],
    items: [
      { href: '/reports', label: 'Attendance Reports', icon: BarChart3 },
      { href: '/reports/streaks', label: 'Streaks', icon: Flame },
      { href: '/reports/sacraments', label: 'Sacrament Prep', icon: Church },
      { href: '/print', label: 'Print Sheets', icon: Printer },
    ],
  },
  {
    id: 'settings', label: 'Settings', icon: Settings,
    match: ['/admin'],
    items: [
      { href: '/admin/users', label: 'Users', icon: ShieldCheck, adminOnly: true },
      { href: '/admin/groups', label: 'Groups', icon: Users, adminOnly: true },
      { href: '/admin/guests', label: 'Guests', icon: UserPlus, adminOnly: true },
      { href: '/admin/import', label: 'Import CSV', icon: Users, adminOnly: true },
      { href: '/admin/flocknote', label: 'Flocknote Sync', icon: Link2, adminOnly: true },
      { href: '/admin/kiosk-devices', label: 'Kiosk Tablets', icon: Monitor, adminOnly: true },
      { href: '/admin/backups', label: 'Backups', icon: DatabaseBackup, adminOnly: true },
      { href: '/admin/summary', label: 'Weekly Email', icon: Mail, adminOnly: true },
      { href: '/admin/audit', label: 'Audit Log', icon: ScrollText, adminOnly: true },
    ],
  },
];

export default function Navbar({ user }: NavProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const navRef = useRef<HTMLElement>(null);
  const router = useRouter();
  const pathname = usePathname();

  // Close an open dropdown on outside click or Escape
  useEffect(() => {
    if (!openMenu) return;
    const onClick = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) setOpenMenu(null);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpenMenu(null); };
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [openMenu]);

  // Any navigation closes the menus
  useEffect(() => { setOpenMenu(null); setMobileOpen(false); }, [pathname]);

  async function logout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/');
  }

  const isActive = (href: string) => pathname === href || pathname.startsWith(href + '/');
  const sectionActive = (s: NavSection) => s.match.some(m => pathname === m || pathname.startsWith(m + '/'));

  const visible = (items: NavItem[]) => items.filter(i => !i.adminOnly || user.role === 'admin');
  const sections = SECTIONS.filter(s => visible(s.items).length > 0);

  return (
    <header className="bg-primary-700 text-white shadow-el3 sticky top-0 z-40">
      <div className="h-1 bg-gold-400 w-full" />

      <div className="max-w-7xl mx-auto px-4 md:px-6">
        <div className="flex items-center justify-between h-16">

          {/* ── Leading: logo + title ── */}
          <Link href="/dashboard" className="flex items-center flex-shrink-0" aria-label={APP_NAME}>
            {/* Full lockup where there's room; the icon alone on narrow screens */}
            <Image src="/brand/lockup-horizontal-reversed.svg" alt={APP_NAME}
              width={764} height={128} priority unoptimized
              className="hidden lg:block h-8 w-auto" />
            <Image src="/brand/icon.svg" alt={APP_NAME}
              width={120} height={120} priority unoptimized
              className="lg:hidden h-9 w-9" />
          </Link>

          {/* ── Center: grouped nav ── */}
          <nav ref={navRef} className="hidden md:flex items-center gap-1">
            <Link
              href={DASHBOARD.href}
              className={`flex items-center gap-2 px-4 py-2 rounded-full text-sm font-medium transition-all
                ${isActive(DASHBOARD.href)
                  ? 'bg-white/20 text-white shadow-el1'
                  : 'text-primary-100 hover:bg-white/10 hover:text-white'}`}
            >
              <DASHBOARD.icon size={16} />
              {DASHBOARD.label}
            </Link>

            {sections.map(section => {
              const Icon = section.icon;
              const open = openMenu === section.id;
              return (
                <div key={section.id} className="relative">
                  <button
                    onClick={() => setOpenMenu(open ? null : section.id)}
                    aria-expanded={open}
                    className={`flex items-center gap-2 px-4 py-2 rounded-full text-sm font-medium transition-all
                      ${sectionActive(section)
                        ? 'bg-white/20 text-white shadow-el1'
                        : 'text-primary-100 hover:bg-white/10 hover:text-white'}`}
                  >
                    <Icon size={16} />
                    {section.label}
                    <ChevronDown size={13} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
                  </button>
                  {open && (
                    <div className="absolute top-full left-0 mt-2 w-56 bg-white rounded-2xl shadow-el3 z-50 py-2 overflow-hidden">
                      {visible(section.items).map(({ href, label, icon: ItemIcon }) => (
                        <Link
                          key={href}
                          href={href}
                          className={`flex items-center gap-3 px-4 py-2.5 text-sm transition-colors
                            ${isActive(href)
                              ? 'bg-primary-50 text-primary-800 font-medium'
                              : 'text-gray-700 hover:bg-surface-container'}`}
                        >
                          <ItemIcon size={15} className="text-primary-500 flex-shrink-0" />
                          {label}
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </nav>

          {/* ── Trailing: user + actions ── */}
          <div className="flex items-center gap-1">
            <GlobalSearch />
            <div className="hidden xl:block text-right mr-2">
              <p className="text-sm font-medium leading-tight">{user.name}</p>
              <p className="text-xs text-gold-400 capitalize">{user.role.replace('_', ' ')}</p>
            </div>
            <Link
              href="/account"
              title="My Account"
              className={`btn-icon text-primary-100 hover:text-white hidden md:flex
                ${isActive('/account') ? 'bg-white/20' : ''}`}
            >
              <UserCog size={18} />
            </Link>
            <button onClick={logout} title="Sign out"
              className="btn-icon text-primary-100 hover:text-white hidden md:flex">
              <LogOut size={18} />
            </button>

            <button
              onClick={() => setMobileOpen(!mobileOpen)}
              className="btn-icon text-primary-100 hover:text-white md:hidden"
              aria-label="Menu"
            >
              {mobileOpen ? <X size={22} /> : <Menu size={22} />}
            </button>
          </div>
        </div>
      </div>

      {/* ── Mobile drawer ── */}
      {mobileOpen && (
        <div className="md:hidden border-t border-white/10 bg-primary-900 max-h-[80vh] overflow-y-auto">
          <div className="pt-3">
            <GlobalSearch variant="mobile" />
          </div>
          <div className="px-4 py-3 space-y-1">
            <Link
              href={DASHBOARD.href}
              className={`flex items-center gap-3 px-4 py-3 rounded-2xl text-sm font-medium transition-colors
                ${isActive(DASHBOARD.href) ? 'bg-white/20 text-white' : 'text-primary-100 hover:bg-white/10 hover:text-white'}`}
            >
              <DASHBOARD.icon size={18} />
              {DASHBOARD.label}
            </Link>

            {sections.map(section => (
              <div key={section.id}>
                <div className="px-4 pt-3 pb-1">
                  <p className="text-xs font-medium text-primary-400 uppercase tracking-wider">{section.label}</p>
                </div>
                {visible(section.items).map(({ href, label, icon: ItemIcon }) => (
                  <Link
                    key={href}
                    href={href}
                    className={`flex items-center gap-3 px-4 py-3 rounded-2xl text-sm font-medium transition-colors
                      ${isActive(href) ? 'bg-white/20 text-white' : 'text-primary-100 hover:bg-white/10 hover:text-white'}`}
                  >
                    <ItemIcon size={18} />
                    {label}
                  </Link>
                ))}
              </div>
            ))}

            <div className="border-t border-white/10 mt-2 pt-2">
              <div className="flex items-center gap-3 px-4 py-2 mb-1">
                <div className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-xs font-semibold">
                  {user.name.split(' ').map(p => p[0]).join('').slice(0, 2).toUpperCase()}
                </div>
                <div>
                  <p className="text-sm font-medium text-white">{user.name}</p>
                  <p className="text-xs text-gold-400 capitalize">{user.role.replace('_', ' ')}</p>
                </div>
              </div>
              <Link href="/account"
                className="flex items-center gap-3 px-4 py-3 rounded-2xl text-sm text-primary-100 hover:bg-white/10 transition-colors">
                <UserCog size={18} /> My Account
              </Link>
              <button onClick={logout}
                className="flex items-center gap-3 px-4 py-3 rounded-2xl text-sm text-primary-100 hover:bg-white/10 w-full transition-colors">
                <LogOut size={18} /> Sign out
              </button>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
