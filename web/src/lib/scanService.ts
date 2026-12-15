import type { DeepScanResult, MedicineExtraction } from '@/types';
import { API_BASE, ApiError, apiFetch, getToken } from './api';

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const ALLOWED_EXTS = new Set(['jpg', 'jpeg', 'png', 'pdf']);
const POLL_TIMEOUT_MS = 60000;

export function validateScanFile(file: File): string | null {
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  if (!ALLOWED_EXTS.has(ext)) {
    return `Unsupported file type (.${ext || 'unknown'}). Please upload JPG, PNG, or PDF.`;
  }
  if (file.size > MAX_FILE_BYTES) {
    return `"${file.name}" exceeds the 10 MB size limit.`;
  }
  return null;
}

export async function submitScanJob(files: File[]): Promise<{ job_id: string; status: string }> {
  const form = new FormData();
  files.forEach((f) => form.append('files', f, f.name));
  const token = getToken();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45000);
  try {
    const res = await fetch(`${API_BASE}/scan`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: form,
      signal: controller.signal,
    });
    if (!res.ok) {
      let detail = `Upload failed (${res.status})`;
      try {
        const data = await res.json();
        detail = data.detail || detail;
      } catch {
        // ignore
      }
      throw new ApiError(detail, res.status);
    }
    return (await res.json()) as { job_id: string; status: string };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new ApiError('Upload timed out. Please try again with a smaller image.', 408);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export async function pollScanStatus(jobId: string): Promise<{
  status: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
  extraction?: {
    overall_confidence?: number;
    confidence_score?: number;
    medicines?: MedicineExtraction[];
    raw_text?: string;
    ocr_text?: string;
  };
  image_ids?: string[];
  error?: string;
}> {
  return apiFetch(`/scan/status/${encodeURIComponent(jobId)}`, { method: 'GET' });
}

export async function runFullScan(
  files: File[],
  callbacks?: {
    onJobCreated?: (jobId: string) => void;
    onStageChange?: (stage: number) => void;
    shouldCancel?: () => boolean;
  },
): Promise<{
  jobId: string;
  medicines: MedicineExtraction[];
  confidence: number;
  rawText: string;
  imageIds: string[];
}> {
  callbacks?.onStageChange?.(0);
  const { job_id, status } = await submitScanJob(files);
  callbacks?.onJobCreated?.(job_id);

  if (status === 'COMPLETED') {
    const immediate = await pollScanStatus(job_id);
    const ext = immediate.extraction || {};
    return {
      jobId: job_id,
      medicines: ext.medicines || [],
      confidence: ext.overall_confidence ?? ext.confidence_score ?? 0,
      rawText: ext.raw_text ?? ext.ocr_text ?? '',
      imageIds: immediate.image_ids || [],
    };
  }

  const started = Date.now();
  let attempts = 0;

  while (Date.now() - started < POLL_TIMEOUT_MS) {
    if (callbacks?.shouldCancel?.()) {
      throw new ApiError('Scan cancelled.', 499);
    }

    const elapsed = Date.now() - started;
    callbacks?.onStageChange?.(elapsed < 8000 ? 1 : elapsed < 20000 ? 2 : 3);

    const delay = Math.min(2000 * Math.pow(1.2, Math.min(attempts, 5)), 5000);
    await new Promise((r) => setTimeout(r, delay));
    attempts += 1;

    if (callbacks?.shouldCancel?.()) {
      throw new ApiError('Scan cancelled.', 499);
    }

    try {
      const result = await pollScanStatus(job_id);
      if (result.status === 'FAILED') {
        throw new ApiError(result.error || 'Prescription analysis failed.', 422);
      }
      if (result.status === 'COMPLETED') {
        const ext = result.extraction || {};
        return {
          jobId: job_id,
          medicines: (ext.medicines || []).map((m, i) => ({
            ...m,
            id: m.id || `${Date.now()}-${i}`,
          })),
          confidence: ext.overall_confidence ?? ext.confidence_score ?? 0,
          rawText: ext.raw_text ?? ext.ocr_text ?? '',
          imageIds: result.image_ids || [],
        };
      }
    } catch (err) {
      if (err instanceof ApiError && (err.status === 422 || err.status === 401 || err.status === 404)) {
        throw err;
      }
      // transient poll error — keep retrying until timeout
    }
  }

  throw new ApiError('Analysis timed out after 60 seconds. Please try a clearer image.', 408);
}

export async function runDeepAnalyze(file: File): Promise<DeepScanResult> {
  const form = new FormData();
  form.append('file', file, file.name);
  return apiFetch<DeepScanResult>('/scan/analyze', { method: 'POST', body: form }, true, 45000);
}
