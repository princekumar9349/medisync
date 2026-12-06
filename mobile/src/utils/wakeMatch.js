/**
 * Does this speech-recognition text contain the wake word "Medi"?
 *
 * Phone recognisers rarely write "Medi" exactly: they return Maddy, Mehdi, Maddie, Mady,
 * "me di" and so on. Matches whole words only, so "medicine" and "media" do not wake it.
 */
const WAKE_WORD = /(^|\s)(?:m[ae]h?d{1,2}(?:i|y|ie|ee)|me\s?di|मे[डद][ीि]|मै[डद][ीि])(?=\s|$)/;

export function isWakeWord(text) {
  const clean = String(text || '')
    .toLowerCase()
    .replace(/[^a-zऀ-ॿ\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return WAKE_WORD.test(clean);
}
