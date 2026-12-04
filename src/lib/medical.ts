/**
 * Medical fields are free text, and most families answer "None". Those answers
 * are useful to keep (they mean the question was asked) but must not raise a
 * medical alert — a red box on every second student teaches leaders to ignore
 * it, which is exactly when a real allergy gets missed.
 *
 * Anything that isn't a plain "no" counts as real information.
 */

const NO_INFO = new Set([
  'none', 'none.', 'no', 'n/a', 'na', 'nil', 'nope', 'nothing', 'not applicable',
  'none known', 'none reported', 'none at this time', 'none currently', 'none that i know of',
  'none that we know of', 'no allergies', 'no known allergies', 'no allergies known', 'nka',
  'no medical', 'no medical conditions', 'no conditions', 'no concerns', 'no issues',
  'no known medical conditions', 'healthy', 'n/a.', '-', '--', '—', '.', '0',
]);

/** True when the value says something a leader actually needs to know. */
export function hasMedicalInfo(value?: string | null): boolean {
  const text = (value || '').trim().toLowerCase().replace(/\s+/g, ' ');
  if (!text) return false;
  return !NO_INFO.has(text);
}

/** The value if it carries real information, otherwise an empty string. */
export function medicalValue(value?: string | null): string {
  return hasMedicalInfo(value) ? (value || '').trim() : '';
}

export interface MedicalFields {
  allergies?: string | null;
  food_allergies?: string | null;
  conditions?: string | null;
  special_needs?: string | null;
}

export interface MedicalAlert {
  allergies?: string;
  food_allergies?: string;
  conditions?: string;
  special_needs?: string;
}

/**
 * What to warn about at check-in: allergies (medical or food), medical
 * conditions, and learning needs. Medications and doctor details are on the
 * profile but aren't an alert on their own. Null when there's nothing to say.
 */
export function medicalAlertFor(m?: MedicalFields | null): MedicalAlert | null {
  if (!m) return null;
  const alert: MedicalAlert = {};
  if (hasMedicalInfo(m.allergies)) alert.allergies = m.allergies!.trim();
  if (hasMedicalInfo(m.food_allergies)) alert.food_allergies = m.food_allergies!.trim();
  if (hasMedicalInfo(m.conditions)) alert.conditions = m.conditions!.trim();
  if (hasMedicalInfo(m.special_needs)) alert.special_needs = m.special_needs!.trim();
  return Object.keys(alert).length ? alert : null;
}
