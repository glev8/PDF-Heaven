// Tiny API client. All calls are same-origin; nginx (prod) or Vite (dev) proxies /api.

async function get(path, params = {}) {
  const qs = new URLSearchParams(
    Object.entries(params).filter(([, v]) => v !== '' && v != null)
  ).toString();
  const res = await fetch(`/api${path}${qs ? '?' + qs : ''}`);
  if (!res.ok) throw new Error(`${path} -> ${res.status}`);
  return res.json();
}

export const api = {
  requests: (f) => get('/requests', f),
  devices: () => get('/devices'),
  stats: (f) => get('/stats', f),
  renameDevice: (id, body) =>
    fetch(`/api/devices/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }).then((r) => r.json()),
};

// Live feed via Server-Sent Events. Returns an unsubscribe fn.
export function subscribeLive(onRow) {
  const es = new EventSource('/api/stream');
  es.onmessage = (e) => {
    try { onRow(JSON.parse(e.data)); } catch { /* ignore heartbeats */ }
  };
  return () => es.close();
}
