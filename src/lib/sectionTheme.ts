// Section accent colours for wayfinding. Deliberately muted and tonally
// close to the navy brand. Red, violet and reddish-orange are excluded —
// they already mean medical, sacrament prep and Confirmation.

export interface SectionTheme {
  id: string;
  label: string;
  /** Full-strength accent — rules, underlines */
  color: string;
  /** Light tint for icons and small labels on a dark banner */
  light: string;
  /** Darkened section colour used as a header background in option B */
  tint: string;
}

const NEUTRAL: SectionTheme = {
  id: 'none', label: '', color: '#fbdd78', light: '#fbdd78', tint: '#042f40',
};

const SECTIONS: (SectionTheme & { match: string[] })[] = [
  {
    id: 'people', label: 'People',
    color: '#337da8', light: '#7fb3d5', tint: '#1b4d6b',
    match: ['/students', '/families', '/admin/leaders'],
  },
  {
    id: 'gatherings', label: 'Gatherings',
    color: '#17836b', light: '#6cc4ae', tint: '#14544a',
    match: ['/attendance', '/events', '/checklists'],
  },
  {
    id: 'discipleship', label: 'Discipleship',
    color: '#c9821f', light: '#e8bd72', tint: '#6b4a15',
    match: ['/moments', '/path', '/service'],
  },
  {
    id: 'reports', label: 'Reports',
    color: '#4a5f8a', light: '#a8b8d4', tint: '#2e3d5c',
    match: ['/reports', '/print'],
  },
  {
    id: 'settings', label: 'Settings',
    color: '#6f8996', light: '#b8c8d0', tint: '#33454d',
    match: ['/admin', '/account'],
  },
];

/** Which section does this path belong to? Dashboard stays neutral navy. */
export function themeForPath(pathname: string): SectionTheme {
  // Longest match wins so /admin/leaders lands in People, not Settings
  let best: (SectionTheme & { match: string[] }) | null = null;
  let bestLen = 0;
  for (const s of SECTIONS) {
    for (const m of s.match) {
      if ((pathname === m || pathname.startsWith(m + '/')) && m.length > bestLen) {
        best = s; bestLen = m.length;
      }
    }
  }
  if (!best) return NEUTRAL;
  const { match: _m, ...theme } = best;
  void _m;
  return theme;
}
