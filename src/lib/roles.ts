// User roles. Everything outside `admin` carries the same permissions —
// per-group access is what actually governs what a non-admin can see and do.
// 'staff' is retained only so pre-existing accounts keep working.

export type Role = 'admin' | 'catechist' | 'core_team' | 'staff';

export const ROLES: Role[] = ['admin', 'catechist', 'core_team', 'staff'];

/** Roles offered when creating or editing a user. */
export const ASSIGNABLE_ROLES: Role[] = ['catechist', 'core_team', 'admin'];

export const ROLE_LABELS: Record<Role, string> = {
  admin: 'Admin',
  catechist: 'Catechist',
  core_team: 'Core Team',
  staff: 'Staff (legacy)',
};

export const ROLE_DESCRIPTIONS: Record<Role, string> = {
  admin: 'Full access, including the Path of Discipleship, users, and parish settings',
  catechist: 'Religious Education classroom leader',
  core_team: 'Adult who helps with High School Youth Group',
  staff: 'Older account — same access as Catechist',
};

export const ROLE_BADGE: Record<Role, string> = {
  admin: 'bg-purple-100 text-purple-700',
  catechist: 'bg-primary-100 text-primary-800',
  core_team: 'bg-gold-300/60 text-primary-900',
  staff: 'bg-surface-container text-gray-600',
};

export function isValidRole(r: unknown): r is Role {
  return typeof r === 'string' && (ROLES as string[]).includes(r);
}

export function roleLabel(r?: string): string {
  return isValidRole(r) ? ROLE_LABELS[r] : (r || '—');
}

/** Admins are the only role that can change parish-wide settings. */
export function isAdmin(r?: string): boolean {
  return r === 'admin';
}
