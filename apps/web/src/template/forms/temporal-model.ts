import { parseStamp } from './calendar-model.ts';
export function validTemporalValue(
  kind: 'time' | 'month' | 'datetime-local',
  value: unknown,
): boolean {
  // Optional fields may be empty. Requiredness belongs to the caller's schema.
  if (value === undefined || value === null || value === '') return true;
  if (typeof value !== 'string') return false;
  const time = /^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?$/;
  if (kind === 'time') return time.test(value);
  if (kind === 'month')
    return (
      /^\d{4}-(?:0[1-9]|1[0-2])$/.test(value) && value.slice(0, 4) !== '0000'
    );
  const parts = value.split('T');
  return parts.length === 2 && !!parseStamp(parts[0]!) && time.test(parts[1]!);
}
