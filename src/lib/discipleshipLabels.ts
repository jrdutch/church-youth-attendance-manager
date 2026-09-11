// Client-safe labels for Ministry Moments and the Path of Discipleship.

export const MOMENT_TYPE_LABELS: Record<string, string> = {
  conversation: 'Conversation',
  decision: 'Decision',
  prayer: 'Prayer request',
  milestone: 'Milestone',
  concern: 'Concern',
  follow_up: 'Follow-up needed',
};

export const MOMENT_TYPE_BADGE: Record<string, string> = {
  conversation: 'bg-primary-100 text-primary-800',
  decision: 'bg-emerald-100 text-emerald-800',
  prayer: 'bg-violet-100 text-violet-800',
  milestone: 'bg-gold-300/60 text-primary-800',
  concern: 'bg-amber-100 text-amber-800',
  follow_up: 'bg-blue-100 text-blue-800',
};

/** Five Thresholds of Conversion — Weddell, per the parish Path of Discipleship plan. */
export const THRESHOLD_NAMES: Record<number, string> = {
  1: 'Initial Trust',
  2: 'Spiritual Curiosity',
  3: 'Openness',
  4: 'Spiritual Seeking',
  5: 'Intentional Discipleship',
};

/** Warm→bright progression. Deliberately not red/green: this is not a grade. */
export const THRESHOLD_COLOR: Record<number, string> = {
  1: '#9fb3bf',
  2: '#7fa8c4',
  3: '#337da8',
  4: '#d1a53f',
  5: '#c9821f',
};

export const THRESHOLD_BADGE: Record<number, string> = {
  1: 'bg-gray-100 text-gray-700',
  2: 'bg-primary-100 text-primary-800',
  3: 'bg-primary-200 text-primary-900',
  4: 'bg-gold-300/60 text-primary-900',
  5: 'bg-gold-500/40 text-primary-900',
};
