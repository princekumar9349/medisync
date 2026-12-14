'use client';

import { apiMarkDoseSkipped, apiMarkDoseTaken } from './api';

export interface SyncAction {
  id: string;
  operation_type: 'MARK_TAKEN' | 'MARK_SKIPPED';
  priority: number;
  payload: {
    medicine_id: string;
    slot: string;
  };
  created_at: string;
  retry_count: number;
  last_attempt_at: string | null;
  status: 'pending' | 'completed';
  dedupe_key: string;
}

const QUEUE_KEY = 'medisync_sync_queue';
const STALE_MS = 3 * 24 * 60 * 60 * 1000; // 3 days
let isFlushing = false;

function readQueue(): SyncAction[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(QUEUE_KEY);
    return raw ? (JSON.parse(raw) as SyncAction[]) : [];
  } catch {
    return [];
  }
}

function writeQueue(items: SyncAction[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(QUEUE_KEY, JSON.stringify(items));
    window.dispatchEvent(new CustomEvent('medisync:sync-queue-updated', { detail: { count: items.length } }));
  } catch {
    // ignore quota errors
  }
}

export function getPendingSyncCount(): number {
  return readQueue().filter((a) => a.status === 'pending').length;
}

export function enqueueSyncAction(input: {
  operation_type: 'MARK_TAKEN' | 'MARK_SKIPPED';
  priority?: number;
  payload: { medicine_id: string; slot: string };
  dedupe_key: string;
}): SyncAction {
  const queue = readQueue();
  const now = new Date().toISOString();
  const existingIdx = queue.findIndex(
    (item) => item.status === 'pending' && item.dedupe_key === input.dedupe_key,
  );

  if (existingIdx >= 0) {
    queue[existingIdx] = {
      ...queue[existingIdx],
      payload: input.payload,
      created_at: now,
    };
    writeQueue(queue);
    return queue[existingIdx];
  }

  const action: SyncAction = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    operation_type: input.operation_type,
    priority: input.priority ?? 1,
    payload: input.payload,
    created_at: now,
    retry_count: 0,
    last_attempt_at: null,
    status: 'pending',
    dedupe_key: input.dedupe_key,
  };
  queue.push(action);
  writeQueue(queue);
  return action;
}

export async function flushSyncQueue(): Promise<{ processed: number; remaining: number }> {
  if (typeof window === 'undefined' || isFlushing || !navigator.onLine) {
    return { processed: 0, remaining: getPendingSyncCount() };
  }

  isFlushing = true;
  window.dispatchEvent(new CustomEvent('medisync:sync-status', { detail: { status: 'syncing' } }));

  let processed = 0;
  try {
    const queue = readQueue().sort(
      (a, b) => a.priority - b.priority || a.created_at.localeCompare(b.created_at),
    );
    const now = Date.now();
    const updated: SyncAction[] = [];

    for (const action of queue) {
      if (action.status === 'completed') continue;

      const createdAt = new Date(action.created_at).getTime();
      if (now - createdAt > STALE_MS) {
        // Drop stale actions older than 3 days
        continue;
      }

      if (action.retry_count > 0 && action.last_attempt_at) {
        const elapsed = now - new Date(action.last_attempt_at).getTime();
        const backoff = Math.min(1000 * Math.pow(2, action.retry_count), 3_600_000);
        if (elapsed < backoff) {
          updated.push(action);
          continue;
        }
      }

      try {
        if (action.operation_type === 'MARK_TAKEN') {
          await apiMarkDoseTaken(
            action.payload.medicine_id,
            action.payload.slot || '',
            action.created_at,
          );
        } else if (action.operation_type === 'MARK_SKIPPED') {
          await apiMarkDoseSkipped(
            action.payload.medicine_id,
            action.payload.slot || '',
            action.created_at,
          );
        }
        processed += 1;
      } catch (err) {
        const status = (err as { status?: number })?.status;
        if (status && status >= 400 && status < 500) {
          // Drop permanent client errors (e.g. window expired)
          continue;
        }
        updated.push({
          ...action,
          retry_count: action.retry_count + 1,
          last_attempt_at: new Date().toISOString(),
        });
      }
    }

    writeQueue(updated);
    window.dispatchEvent(
      new CustomEvent('medisync:sync-status', {
        detail: { status: updated.length === 0 ? 'synced' : 'pending' },
      }),
    );
    return { processed, remaining: updated.length };
  } finally {
    isFlushing = false;
  }
}
