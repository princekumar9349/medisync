import type { DigitalRx, RxMedicineInput, RxTemplate } from '@/types';
import { API_BASE, ApiError, apiDelete, apiGet, apiPost, apiPut, getToken } from './api';

export const rxList = (patientId?: string) =>
  apiGet<{ prescriptions: DigitalRx[] }>(
    patientId ? `/rx?patient_id=${encodeURIComponent(patientId)}` : '/rx',
  );

export const rxGet = (id: string) => apiGet<DigitalRx>(`/rx/${encodeURIComponent(id)}`);

export const rxIssue = (payload: {
  patient_id: string;
  diagnosis: string;
  complaints?: string;
  allergies?: string;
  vitals?: Record<string, string>;
  medicines: RxMedicineInput[];
  tests?: string;
  advice?: string;
  follow_up_date?: string | null;
}) => apiPost<DigitalRx>('/rx', payload);

export const rxShareToChat = (id: string, note?: string, doctor_id?: string) =>
  apiPost<{ shared: boolean }>(`/rx/${encodeURIComponent(id)}/share`, {
    ...(note ? { note } : {}),
    ...(doctor_id ? { doctor_id } : {}),
  });

export const rxCancel = (id: string, reason: string) =>
  apiPost<{ cancelled: boolean }>(`/rx/${encodeURIComponent(id)}/cancel`, { reason });

export const rxStopMedicine = (id: string, index: number, reason: string) =>
  apiPost<DigitalRx>(`/rx/${encodeURIComponent(id)}/medicines/${index}/stop`, { reason });

export const rxGetSignature = () => apiGet<{ image: string | null }>('/rx/signature');
export const rxSaveSignature = (image: string) =>
  apiPut<{ image: string | null }>('/rx/signature', { image });
export const rxDeleteSignature = () => apiDelete<{ image: string | null }>('/rx/signature');

export const rxGetMedicines = () =>
  apiGet<{ medicines: RxMedicineInput[] }>('/rx/medicines');
export const rxSaveMedicines = (medicines: RxMedicineInput[]) =>
  apiPut<{ medicines: RxMedicineInput[] }>('/rx/medicines', { medicines });

export const rxGetTemplate = () => apiGet<RxTemplate>('/rx/template');
export const rxSaveTemplate = (template: RxTemplate) =>
  apiPut<RxTemplate>('/rx/template', template);

export async function rxHtml(id: string): Promise<string> {
  const token = getToken();
  const res = await fetch(`${API_BASE}/rx/${encodeURIComponent(id)}/html`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) {
    throw new ApiError(`Failed to load prescription HTML (${res.status})`, res.status);
  }
  return res.text();
}
