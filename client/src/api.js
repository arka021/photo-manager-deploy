export const API = import.meta.env.VITE_API_URL || 'http://localhost:4000/api';

export async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch(API + path, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || res.statusText);
  }
  return res.status === 204 ? null : res.json();
}

export async function uploadPhotos(clientId, files, eventId) {
  const fd = new FormData();
  files.forEach((f) => fd.append('files', f));
  if (eventId) fd.append('eventId', eventId);
  const res = await fetch(`${API}/clients/${clientId}/photos`, { method: 'POST', body: fd });
  if (!res.ok) throw new Error('Upload failed');
  return res.json();
}
