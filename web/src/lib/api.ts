import { utcTimes } from './utcTimes';
import type {
  AnalyticsSummary,
  AnalyticsTimelineEvent,
  AnalyticsTrendPoint,
  AppNotification,
  CallingPreferences,
  CaretakerContext,
  CaretakerStatus,
  ChatMessage,
  DoctorDashboardData,
  DoctorInboxThread,
  DoctorPatientDetail,
  DoctorPatientItem,
  EmergencyRecord,
  LinkedDoctor,
  InsightsResponse,
  NotificationPreferences,
  PillboxResponse,
  PrescriptionMedicine,
  UserPrescription,
  UserProfile,
  UserRole,
  WeeklyAdherenceResponse,
} from '@/types';

export const BACKEND_URL = (
  process.env.NEXT_PUBLIC_API_URL || 'https://medi.devlinkhub.in'
).replace(/\/+$/, '');

export const API_BASE =
  process.env.NEXT_PUBLIC_DIRECT_API === 'true' ? BACKEND_URL : '/api/proxy';

export const WS_BASE = BACKEND_URL.replace(/^http/, 'ws');
const ESP_KEY = process.env.NEXT_PUBLIC_ESP_KEY || '';

export const TOKEN_KEY = 'medisync_token';
export const USER_KEY = 'medisync_user';
export const ROLE_KEY = 'medisync_ui_role';
export const CARETAKER_CTX_KEY = 'medisync_caretaker_ctx';
export const ACTIVE_EMERGENCY_KEY = 'medisync_active_emergency';
export const DISMISSED_EMERGENCY_KEY = 'medisync_dismissed_emergency_id';

const FETCH_TIMEOUT_MS = 15000;
const MAX_GET_RETRIES = 2;

let globalLogoutHandler: (() => void) | null = null;

export class ApiError extends Error {
  status: number;
  detail: string;

  constructor(message: string, status = 500) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.detail = message;
  }
}

export function setGlobalLogoutHandler(handler: (() => void) | null): void {
  globalLogoutHandler = handler;
}

export function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(token: string): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(TOKEN_KEY, token);
}

export function clearAuthStorage(): void {
  if (typeof window === 'undefined') return;
  for (const key of [TOKEN_KEY, USER_KEY, ROLE_KEY, CARETAKER_CTX_KEY]) {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // ignore storage errors
    }
  }
}

export function getStoredUser(): UserProfile | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(USER_KEY);
    return raw ? (JSON.parse(raw) as UserProfile) : null;
  } catch {
    return null;
  }
}

export function setStoredUser(user: UserProfile): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function saveUiRole(role: UserRole): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(ROLE_KEY, role);
}

export function getUiRole(): UserRole {
  if (typeof window === 'undefined') return 'patient';
  const role = window.localStorage.getItem(ROLE_KEY);
  if (role === 'doctor' || role === 'caretaker' || role === 'patient') return role;
  return 'patient';
}

export function getCaretakerCtx(): CaretakerContext | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(CARETAKER_CTX_KEY);
    return raw ? (JSON.parse(raw) as CaretakerContext) : null;
  } catch {
    return null;
  }
}

export function setCaretakerCtx(ctx: CaretakerContext): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(CARETAKER_CTX_KEY, JSON.stringify(ctx));
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit = {},
  timeoutMs = FETCH_TIMEOUT_MS,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal,
    });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new ApiError('Request timed out. Please check your connection.', 408);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export async function apiFetch<T = unknown>(
  path: string,
  options: RequestInit = {},
  authenticated = true,
  timeoutMs = FETCH_TIMEOUT_MS,
): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;

  const headers: Record<string, string> = {};
  if (!isFormData) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.headers) {
    const incoming = new Headers(options.headers);
    incoming.forEach((value, key) => {
      headers[key] = value;
    });
    if (isFormData) {
      delete headers['Content-Type'];
    }
  }

  if (authenticated) {
    const token = getToken();
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
  }

  const maxAttempts = method === 'GET' ? MAX_GET_RETRIES + 1 : 1;
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const res = await fetchWithTimeout(
        `${API_BASE}${path}`,
        { ...options, method, headers },
        timeoutMs,
      );

      if (!res.ok) {
        let detail = `Request failed (${res.status})`;
        try {
          const data = await res.json();
          if (typeof data?.detail === 'string') {
            detail = data.detail;
          } else if (Array.isArray(data?.detail) && data.detail[0]?.msg) {
            detail = String(data.detail[0].msg);
          } else if (typeof data?.message === 'string') {
            detail = data.message;
          }
        } catch {
          // non-JSON response
        }

        if (res.status === 401 && authenticated && globalLogoutHandler) {
          globalLogoutHandler();
        }
        throw new ApiError(detail, res.status);
      }

      if (res.status === 204) return {} as T;
      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        return JSON.parse(await res.text(), utcTimes) as T;
      }
      return (await res.text()) as unknown as T;
    } catch (err) {
      lastError = err;
      if (err instanceof ApiError && (err.status === 408 || (err.status >= 400 && err.status < 500))) {
        throw err;
      }
      if (attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, 800));
        continue;
      }
      throw err;
    }
  }

  throw lastError;
}

export const apiGet = <T = unknown>(path: string) => apiFetch<T>(path, { method: 'GET' });
export const apiPost = <T = unknown>(path: string, body?: unknown) =>
  apiFetch<T>(path, { method: 'POST', body: body !== undefined ? JSON.stringify(body) : undefined });
export const apiPut = <T = unknown>(path: string, body?: unknown) =>
  apiFetch<T>(path, { method: 'PUT', body: body !== undefined ? JSON.stringify(body) : undefined });
export const apiPatch = <T = unknown>(path: string, body?: unknown) =>
  apiFetch<T>(path, { method: 'PATCH', body: body !== undefined ? JSON.stringify(body) : undefined });
export const apiDelete = <T = unknown>(path: string, body?: unknown) =>
  apiFetch<T>(path, {
    method: 'DELETE',
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

// ─── System Health ────────────────────────────────────────────────────────────
export const apiHealthCheck = () =>
  apiFetch<{ status: string; version?: string; env?: string }>('/health', { method: 'GET' }, false);

// ─── Auth & Phone Verification ────────────────────────────────────────────────
export async function apiRegister(params: {
  name: string;
  email: string;
  password: string;
  role: 'patient' | 'doctor';
  phone?: string | null;
  specialization?: string | null;
  verify_phone_now?: boolean;
}) {
  return apiFetch<{
    message: string;
    verify_phone_next: boolean;
    user: {
      user_id: string;
      patient_id: string;
      name: string;
      email: string;
      role: 'patient' | 'doctor';
      phone?: string | null;
      specialization?: string | null;
    };
  }>(
    '/auth/register',
    {
      method: 'POST',
      body: JSON.stringify({
        name: params.name,
        email: params.email,
        password: params.password,
        role: params.role,
        phone: params.phone || null,
        specialization: params.specialization || null,
        verify_phone_now: params.verify_phone_now ?? false,
      }),
    },
    false,
  );
}

export async function apiLogin(email: string, password: string) {
  const data = await apiFetch<{ access_token: string; token_type: string }>(
    '/auth/login',
    {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    },
    false,
  );
  if (data.access_token) {
    setToken(data.access_token);
  }
  return data;
}

export async function apiPatientLogin(patientId: string) {
  const data = await apiFetch<{ access_token: string; token_type: string }>(
    '/auth/login/patient',
    {
      method: 'POST',
      body: JSON.stringify({ patient_id: patientId }),
    },
    false,
  );
  if (data.access_token) {
    setToken(data.access_token);
  }
  return data;
}

export async function apiCaretakerLogin(patientId: string, caretakerPin: string) {
  const data = await apiFetch<{
    access_token: string;
    token_type: string;
    linked_patient_id: string;
    patient_name: string;
    caretaker_name?: string | null;
    relationship?: string | null;
    expires_in: number;
    session_number?: number;
  }>(
    '/auth/caretaker-login',
    {
      method: 'POST',
      body: JSON.stringify({
        patient_id: patientId,
        caretaker_pin: caretakerPin,
      }),
    },
    false,
  );

  if (data.access_token) {
    setToken(data.access_token);
    setCaretakerCtx({
      linked_patient_id: data.linked_patient_id,
      patient_name: data.patient_name,
      caretaker_name: data.caretaker_name,
      relationship: data.relationship,
      expires_in: data.expires_in,
      logged_at: Date.now(),
      session_number: data.session_number,
    });
  }
  return data;
}

export const apiVerifyCaretakerPin = (patient_id: string, caretaker_pin: string) =>
  apiPost<{ verified: boolean; patient_name: string }>('/auth/verify-caretaker-pin', {
    patient_id,
    caretaker_pin,
  });

export const apiSetCaretakerPin = (caretaker_pin: string, caretaker_name?: string) =>
  apiPut<{ message: string }>('/auth/set-caretaker-pin', {
    caretaker_pin,
    caretaker_name: caretaker_name || undefined,
  });

export const apiGenerateCaretakerPin = (caretaker_name?: string | null, relationship?: string | null) =>
  apiPost<{ plain_pin: string; patient_id: string }>('/auth/caretaker/generate-pin', {
    caretaker_name: caretaker_name || undefined,
    relationship: relationship || undefined,
  });

export const apiGetCaretakerStatus = () => apiGet<CaretakerStatus>('/auth/caretaker/status');
export const apiRevokeCaretakerAccess = () => apiDelete<{ message: string }>('/auth/caretaker/revoke');
export const apiToggleCaretakerAccess = (enabled: boolean) =>
  apiPatch<{ access_enabled: boolean; message?: string }>('/auth/caretaker/toggle', { enabled });

export const apiForgotPassword = (email: string) =>
  apiFetch<{ sent: boolean; message: string }>(
    '/auth/forgot-password',
    { method: 'POST', body: JSON.stringify({ email }) },
    false,
  );

export const apiResetPassword = (email: string, reset_code: string, new_password: string) =>
  apiFetch<{ message: string }>(
    '/auth/reset-password',
    { method: 'POST', body: JSON.stringify({ email, reset_code, new_password }) },
    false,
  );

export const apiGetSessionInfo = () => apiGet<Record<string, unknown>>('/auth/me/session');
export const apiSendOtp = (phone_number: string) =>
  apiPost<{ message: string }>('/phone/send-otp', { phone_number });
export const apiVerifyOtp = (phone_number: string, otp_code: string) =>
  apiPost<{ message: string; phone_verified: boolean }>('/phone/verify-otp', {
    phone_number,
    otp_code,
  });

// ─── User & Patient Data ──────────────────────────────────────────────────────
export const apiGetMe = () => apiGet<UserProfile>('/me');
export const apiUpdateMe = (data: Partial<UserProfile>) => apiPut<{ message: string }>('/me', data);
export const apiUpdateCallingPreferences = (prefs: CallingPreferences) =>
  apiPut<{ message: string }>('/me/calling-preferences', prefs);
export const apiUpdateCaregiver = (data: {
  caregiver_name?: string;
  caregiver_phone?: string;
  caregiver_relation?: string;
}) => apiPut<{ message: string }>('/me/caregiver', data);

export const apiGetPrescriptions = (limit = 20, skip = 0) =>
  apiGet<{ prescriptions: UserPrescription[]; total: number }>(
    `/user-prescriptions?limit=${limit}&skip=${skip}`,
  );

export const apiSaveUserPrescription = (payload: {
  medicines: Array<Record<string, unknown>>;
  possible_condition?: string;
  doctor_advice?: string[];
  image_ids?: string[];
  verified?: boolean;
}) => apiPost<{ message: string; id: string; image_ids: string[] }>('/user-prescriptions', payload);

export const apiGetInsights = () => apiGet<InsightsResponse>('/insights');
export const apiGetWeeklyAdherence = () => apiGet<WeeklyAdherenceResponse>('/adherence/weekly');
export const apiGetPillboxSlots = () => apiGet<PillboxResponse>('/pillbox');

export const apiMarkDone = (
  med_id: string,
  status: 'taken' | 'missed' | 'skipped',
  slot = '',
  note = '',
  source = 'web',
  authoritative_time?: string | null,
) =>
  apiPost<{ message: string; ok?: boolean; duplicate?: boolean; status: string }>('/mark-done', {
    med_id,
    status,
    slot,
    note,
    source,
    authoritative_time: authoritative_time ?? undefined,
  });

export const apiMarkDoseTaken = (med_id: string, slot = '', authoritative_time?: string | null) =>
  apiMarkDone(med_id, 'taken', slot, '', 'web', authoritative_time);

export const apiMarkDoseSkipped = (med_id: string, slot = '', authoritative_time?: string | null) =>
  apiMarkDone(med_id, 'skipped', slot, '', 'web', authoritative_time);

export const apiDeleteExpired = () => apiDelete<{ deleted_count?: number; message: string }>('/expired');
export const apiPatientDeleteMedicine = (rx_id: string, med_index: number) =>
  apiDelete<{ message: string }>(`/prescription/${rx_id}/medicine/${med_index}`);

export const apiReportSymptom = (symptom: string, severity: number, time_context = 'Unknown') =>
  apiPost<{ message: string }>('/symptoms', { symptom, severity, time_context });

export const apiGetMedicineAnalytics = (days = 30) =>
  apiGet<{
    adherence_score: number;
    weekly_trend: Array<{ day: string; score: number }>;
    missed_medicines: string[];
    timing_consistency: Record<string, number>;
    delay_stats: Record<string, number>;
    time_windows: Record<string, { start: string; end: string }>;
    daily_logs: Array<{ date: string; status: string; delay_minutes: number; medicine: string }>;
  }>(`/medicine/analytics?days=${days}`);

export const apiGetSmartReport = (days = 30) =>
  apiGet<{
    report_text: string;
    critical_alerts: string[];
    confidence_score: number;
  }>(`/medicine/smart-report?days=${days}`);

export const apiGetVoiceReminder = (medicine_name: string, slot = 'morning', language = 'en') =>
  apiPost<{ message?: string; audio_base64?: string }>('/voice-reminder', {
    medicine_name,
    slot,
    language,
  });

// ─── Analytics Snapshots ──────────────────────────────────────────────────────
export const apiGetAnalyticsSummary = () => apiGet<AnalyticsSummary>('/analytics/me/summary');
export const apiGetAnalyticsTrends = (days: 7 | 30 = 7) =>
  apiGet<AnalyticsTrendPoint[]>(`/analytics/me/trends?days=${days}`);
export const apiGetAnalyticsTimeline = (limit = 20, before?: string | null) =>
  apiGet<{ events: AnalyticsTimelineEvent[]; next_cursor: string | null; has_more: boolean }>(
    `/analytics/me/timeline?limit=${limit}${before ? `&before=${encodeURIComponent(before)}` : ''}`,
  );
export const apiGetDoctorAnalyticsPatients = () =>
  apiGet<
    Array<{
      user_id: string;
      name: string;
      risk_score?: number;
      risk_level?: string;
      adherence_7d?: number;
    }>
  >('/analytics/doctor/patients');

// ─── Chat & Doctor Messaging ──────────────────────────────────────────────────
export const apiChat = (question: string, language: 'en' | 'hi' = 'en', user_data: Record<string, unknown> = {}) =>
  apiPost<unknown>('/chat', { question, language, user_data });

export async function apiChatAudio(file: Blob, language: 'en' | 'hi' = 'en') {
  const form = new FormData();
  form.append('file', file, 'voice.webm');
  return apiFetch<unknown>(`/chat/audio?language=${encodeURIComponent(language)}`, {
    method: 'POST',
    body: form,
  }, true, 30000);
}

export const apiSendDoctorMessage = (message: string) =>
  apiPost<{ messages: ChatMessage[]; unread_count: number; total: number }>('/doctor/message', {
    message,
  });

export const apiGetDoctorMessages = (limit = 50, skip = 0) =>
  apiGet<{ messages: ChatMessage[]; unread_count: number; total: number }>(
    `/doctor/messages?limit=${limit}&skip=${skip}`,
  );

export const apiGetChatUnread = () => apiGet<{ unread: number }>('/chat-unread');

// ─── Doctor Endpoints ─────────────────────────────────────────────────────────
export const apiGetDoctorDashboard = () => apiGet<DoctorDashboardData>('/doctor/dashboard');
export const apiGetDoctorPatients = () =>
  apiGet<{ patients: DoctorPatientItem[] }>('/doctor/patients');
export const apiGetPatientProfile = (patientId: string) =>
  apiGet<DoctorPatientDetail>(`/doctor/patient/${encodeURIComponent(patientId)}`);

export const apiSearchAllPatients = (q = '', limit = 20) =>
  apiGet<{
    patients: Array<{
      user_id: string;
      patient_id: string;
      name: string;
      age?: number;
      gender?: string;
      is_assigned: boolean;
    }>;
    total: number;
    query: string;
  }>(`/doctor/all-patients?q=${encodeURIComponent(q)}&limit=${limit}`);

export const apiAssignPatient = (patient_user_id: string) =>
  apiPost<{ message: string }>('/doctor/assign-patient', { patient_user_id });

export const apiGetMyDoctors = () =>
  apiGet<{ doctors: LinkedDoctor[] }>('/doctor/my-doctors');
export const apiRegisterDoctor = (doctor_patient_id: string) =>
  apiPost<{ message: string; doctor_name: string; doctor_id: string }>('/doctor/register-doctor', {
    doctor_patient_id,
  });

export const apiDoctorGetInbox = () =>
  apiGet<{ threads: DoctorInboxThread[] }>('/doctor/inbox');
export const apiDoctorGetPatientThread = (patientId: string) =>
  apiGet<{ messages: ChatMessage[]; unread_count: number; total: number }>(
    `/doctor/patient-thread/${encodeURIComponent(patientId)}`,
  );
export const apiDoctorSendReply = (patient_id: string, message: string) =>
  apiPost<{ messages: ChatMessage[]; unread_count: number; total: number }>('/doctor/reply', {
    patient_id,
    message,
  });
export const apiMarkDoctorMessagesSeen = (patient_id: string) =>
  apiPost<{ marked_seen: number }>('/doctor/mark-seen', { patient_id });
export const apiBroadcastAlert = (message: string, severity: 'info' | 'warning' | 'urgent' = 'info') =>
  apiPost<{ message: string; count?: number }>('/doctor/broadcast', { message, severity });

export const apiGetDoctorProfile = () => apiGet<UserProfile>('/doctor/profile');
export const apiUpdateDoctorProfile = (data: {
  specialization?: string;
  clinic_name?: string;
  clinic_address?: string;
  availability_status?: string;
  emergency_available?: boolean;
  consultation_timings?: string;
}) => apiPut<{ message: string }>('/doctor/profile', data);

export const apiAddMedicine = (medicineData: PrescriptionMedicine & { patient_id: string }) =>
  apiPost<{ message: string }>('/doctor/medicine/add', medicineData);
export const apiEditMedicine = (
  medicineData: PrescriptionMedicine & { patient_id: string; medicine_index: number },
) => apiPut<{ message: string }>('/doctor/medicine/edit', medicineData);
export const apiDeleteMedicine = (patient_id: string, medicine_index: number) =>
  apiDelete<{ message: string }>('/doctor/medicine/delete', { patient_id, medicine_index });

export const apiAddClinicalNote = (patient_id: string, note: string, is_private = true) =>
  apiPost<{ message: string }>('/doctor/notes/add', { patient_id, note, is_private });
export const apiGetClinicalNotes = (patientId: string) =>
  apiGet<{ notes: Array<{ id: string; note: string; is_private: boolean; timestamp: string }> }>(
    `/doctor/notes/${encodeURIComponent(patientId)}`,
  );

export const apiAddFollowUp = (patient_id: string, note: string, follow_up_date: string) =>
  apiPost<{ message: string }>('/doctor/followup/add', { patient_id, note, follow_up_date });
export const apiGetFollowUps = () =>
  apiGet<{
    followups: Array<{
      id: string;
      patient_id: string;
      patient_name: string;
      note: string;
      follow_up_date: string;
      status: string;
    }>;
  }>('/doctor/followups');

export const apiGetAuditTrail = (patientId: string) =>
  apiGet<{ logs: Array<{ action: string; detail: string; timestamp: string }> }>(
    `/doctor/audit/${encodeURIComponent(patientId)}`,
  );

// ─── Emergency SOS ────────────────────────────────────────────────────────────
function normalizeEmergency(em: EmergencyRecord): EmergencyRecord {
  const resolvedId = em.id || em.emergency_id || '';
  return {
    ...em,
    id: resolvedId,
    emergency_id: em.emergency_id || resolvedId,
  };
}

export const apiTriggerEmergency = async (note = '', location: string | null = null) => {
  const res = await apiPost<{ message: string; emergency: EmergencyRecord; is_duplicate: boolean }>(
    '/doctor/emergency/trigger',
    { note, location },
  );
  return {
    ...res,
    emergency: res.emergency ? normalizeEmergency(res.emergency) : res.emergency,
  };
};
export const apiGetEmergencyStatus = async () => {
  const res = await apiGet<{ has_active: boolean; emergency?: EmergencyRecord | null }>(
    '/doctor/emergency/status',
  );
  return {
    ...res,
    emergency: res.emergency ? normalizeEmergency(res.emergency) : res.emergency,
  };
};
export const apiGetActiveEmergencies = async () => {
  const res = await apiGet<{ emergencies: EmergencyRecord[] }>('/doctor/emergency/active');
  return {
    emergencies: (res.emergencies || []).map(normalizeEmergency),
  };
};
export const apiAcceptEmergency = (emergencyId: string) =>
  apiPut<{ message: string; responder: string }>(
    `/doctor/emergency/accept?emergency_id=${encodeURIComponent(emergencyId)}`,
  );
export const apiResolveEmergency = (emergency_id: string, note = '') =>
  apiPut<{ message: string }>('/doctor/emergency/resolve', { emergency_id, note });

// ─── Notifications ────────────────────────────────────────────────────────────
export const apiGetNotifications = (
  limit = 50,
  skip = 0,
  notifType: string | null = null,
  unreadOnly = false,
) => {
  const params = new URLSearchParams({
    limit: String(limit),
    skip: String(skip),
    unread_only: String(unreadOnly),
  });
  if (notifType && notifType !== 'all') params.set('notif_type', notifType);
  return apiGet<{ notifications: AppNotification[]; total: number; unread: number }>(
    `/notifications?${params.toString()}`,
  );
};

export const apiGetUnreadNotificationCount = () =>
  apiGet<{ unread: number; by_type: Record<string, number> }>('/notifications/unread-count');

export const apiMarkNotificationsRead = (ids: string[] = [], markAll = false) =>
  apiPost<{ marked_read: number }>('/notifications/mark-read', { ids, mark_all: markAll });

export const apiNotificationAnalytics = (
  notificationId: string,
  event: 'opened' | 'dismissed' | 'action_taken' | 'escalation_triggered',
) =>
  apiPost(`/notifications/analytics/${encodeURIComponent(notificationId)}?event=${encodeURIComponent(event)}`);

export const apiGetNotificationPreferences = () =>
  apiGet<NotificationPreferences>('/notifications/preferences');

export const apiUpdateNotificationPreferences = (prefs: Partial<NotificationPreferences>) =>
  apiPut<{ updated: boolean }>('/notifications/preferences', prefs);

export const apiSendTestPush = () => apiPost<{ message: string }>('/notifications/test-push');

// ─── Voice Assistant (Nurse Asha) & Demo ──────────────────────────────────────
export async function apiVoiceProcess(
  audioBlob: Blob,
  history: Array<{ user: string; assistant: string }>,
) {
  const form = new FormData();
  form.append('audio', audioBlob, 'voice.webm');
  form.append('history', JSON.stringify(history));
  return apiFetch<{
    action: string;
    screen?: string | null;
    slot?: number | null;
    medicine?: string | null;
    payload?: Record<string, unknown> | null;
    response: string;
    transcript?: string;
    confidence?: number;
  }>('/voice-ai/process', { method: 'POST', body: form }, true, 25000);
}

export const apiVoiceAsk = (
  text: string,
  history: Array<{ user: string; assistant: string }>,
) =>
  apiPost<{
    action: string;
    screen?: string | null;
    slot?: number | null;
    medicine?: string | null;
    payload?: Record<string, unknown> | null;
    response: string;
    confidence?: number;
  }>('/voice-ai/ask', { text, history });

export const apiVoiceSpeak = (text: string) =>
  apiPost<{ format: string; audio_base64: string }>('/voice-ai/speak', { text });

export const apiInitiateVoiceCall = (payload: {
  user_id: string;
  phone_number: string;
  med_id: string;
  medicine_name: string;
  slot: string;
  is_critical?: boolean;
}) => apiPost<{ status: string; message?: string }>('/voice-ai/initiate', payload);

// ─── IoT / ESP8266 Dispenser ──────────────────────────────────────────────────
export async function apiGetDeviceSchedule(patientId: string) {
  if (!ESP_KEY || !patientId) return null;
  try {
    const res = await fetchWithTimeout(
      `${API_BASE}/device/schedule?patient_id=${encodeURIComponent(patientId)}&key=${encodeURIComponent(ESP_KEY)}`,
      { method: 'GET' },
      5000,
    );
    if (!res.ok) return null;
    return (await res.json()) as {
      medicines?: Array<{ name: string; slot: string; status: string }>;
    };
  } catch {
    return null;
  }
}
