// Client-safe display helpers for events (no DB imports).

export const MINISTRY_LABELS: Record<string, string> = {
  religious_education: 'Religious Education',
  youth_group: 'Youth Group',
};

export const TYPE_LABELS: Record<string, string> = {
  class: 'Class',
  retreat: 'Retreat',
  conference: 'Conference',
  service: 'Service',
  play: 'Play',
};

export const RECURRENCE_LABELS: Record<string, string> = {
  none: 'Does not repeat',
  daily: 'Daily',
  weekdays: 'Every weekday (Mon–Fri)',
  weekly: 'Weekly',
  monthly: 'Monthly',
};

// Tailwind classes per event type badge (kept subtle, brand-adjacent).
export const TYPE_BADGE: Record<string, string> = {
  class: 'bg-primary-100 text-primary-800',
  retreat: 'bg-violet-100 text-violet-800',
  conference: 'bg-blue-100 text-blue-800',
  service: 'bg-emerald-100 text-emerald-800',
  play: 'bg-amber-100 text-amber-800',
};

export const MINISTRY_BADGE: Record<string, string> = {
  religious_education: 'bg-gold-300/50 text-primary-800',
  youth_group: 'bg-primary-700 text-white',
};
