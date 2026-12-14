const DEFAULT_FALLBACK = "I'm having trouble right now. Please try again.";

function extractFromObject(obj: unknown, depth = 0): string | null {
  if (!obj || typeof obj !== 'object' || depth > 2) return null;
  const record = obj as Record<string, unknown>;
  const keys = ['response', 'answer', 'text', 'message', 'content', 'reply'];
  for (const key of keys) {
    const val = record[key];
    if (typeof val === 'string' && val.trim()) {
      return cleanText(val);
    }
    if (val && typeof val === 'object') {
      const nested = extractFromObject(val, depth + 1);
      if (nested) return nested;
    }
  }
  return null;
}

export function cleanText(str: string): string {
  let out = str.trim();

  // Strip Python dict string wrapper: {'response': "..."}
  const pyMatch = out.match(/^\{\s*['"](?:response|answer|text|message)['"]\s*:\s*(['"])([\s\S]*)\1\s*\}$/);
  if (pyMatch?.[2]) {
    out = pyMatch[2];
  }

  // Unwrap JSON-stringified object
  if (out.startsWith('{') && out.endsWith('}')) {
    try {
      const parsed = JSON.parse(out);
      const extracted = extractFromObject(parsed);
      if (extracted) return extracted;
    } catch {
      // keep raw string if not valid JSON
    }
  }

  out = out.replace(/\\n/g, '\n').replace(/\\t/g, '  ');

  if (
    (out.startsWith('"') && out.endsWith('"')) ||
    (out.startsWith("'") && out.endsWith("'"))
  ) {
    out = out.slice(1, -1);
  }

  return out.replace(/\n{3,}/g, '\n\n').trim();
}

export function parseAIResponse(raw: unknown, fallback = DEFAULT_FALLBACK): string {
  if (raw == null) return fallback;
  if (typeof raw === 'string') {
    const cleaned = cleanText(raw);
    return cleaned || fallback;
  }
  if (typeof raw === 'object') {
    const extracted = extractFromObject(raw);
    if (extracted) return extracted;
  }
  return fallback;
}
