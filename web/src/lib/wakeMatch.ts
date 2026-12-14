const WAKE_WORD_REGEX = /\b(?:m[ae]h?d{1,2}(?:i|y|ie|ee)|me\s+di)\b/i;
const HINDI_WAKE_WORDS = ['मेडी', 'मेदी', 'मैडी', 'मैदी'];

export function isWakeWord(text: string): boolean {
  if (!text) return false;
  const normalized = text
    .toLowerCase()
    .replace(/[^a-z\u0900-\u097f\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (WAKE_WORD_REGEX.test(normalized)) return true;
  return HINDI_WAKE_WORDS.some((w) => normalized.includes(w));
}
