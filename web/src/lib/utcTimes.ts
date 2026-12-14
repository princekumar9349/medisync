/**
 * The server stores times in UTC but often sends them without a zone, which would be
 * read as local time (IST showed 5½ hours early). Used as a JSON.parse reviver.
 */
const ZONELESS = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/;

export function utcTimes(key: string, value: unknown): unknown {
  const isTime = key === 'timestamp' || key.endsWith('_at');
  return isTime && typeof value === 'string' && ZONELESS.test(value) ? `${value}Z` : value;
}
