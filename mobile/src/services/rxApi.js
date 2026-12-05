/** Digital prescription API calls. */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_BASE, apiGet, apiPost, apiPut, apiDelete as apiFetchDelete } from './api';

export const rxList = (patientId) =>
  apiGet(patientId ? `/rx?patient_id=${encodeURIComponent(patientId)}` : '/rx');
export const rxGet = (id) => apiGet(`/rx/${id}`);
export const rxIssue = (payload) => apiPost('/rx', payload);
export const rxShareToChat = (id) => apiPost(`/rx/${id}/share`, {});
export const rxCancel = (id, reason) => apiPost(`/rx/${id}/cancel`, { reason });
export const rxStopMedicine = (id, index, reason) => apiPost(`/rx/${id}/medicines/${index}/stop`, { reason });
export const rxGetSignature = () => apiGet('/rx/signature');
export const rxSaveSignature = (image) => apiPut('/rx/signature', { image });
export const rxDeleteSignature = () => apiFetchDelete('/rx/signature');
export const rxGetMedicines = () => apiGet('/rx/medicines');
export const rxSaveMedicines = (medicines) => apiPut('/rx/medicines', { medicines });
export const rxGetTemplate = () => apiGet('/rx/template');
export const rxSaveTemplate = (template) => apiPut('/rx/template', template);

/** The printable page, in the doctor's format. */
export async function rxHtml(id) {
  const token = await AsyncStorage.getItem('medisync_token');
  const res = await fetch(`${API_BASE}/rx/${id}/html`, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error(`Could not load the prescription (${res.status}).`);
  return res.text();
}
