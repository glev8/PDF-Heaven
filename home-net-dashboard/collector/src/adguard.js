// Thin client for AdGuard Home's control API.
// Docs: https://github.com/AdguardTeam/AdGuardHome/tree/master/openapi

export class AdGuardClient {
  constructor({ url, user, pass }) {
    this.url = url.replace(/\/$/, '');
    this.auth = 'Basic ' + Buffer.from(`${user}:${pass}`).toString('base64');
  }

  async #get(path) {
    const res = await fetch(this.url + path, { headers: { Authorization: this.auth } });
    if (!res.ok) throw new Error(`AdGuard ${path} -> ${res.status} ${res.statusText}`);
    return res.json();
  }

  // Most recent query-log entries, newest first. AdGuard returns up to `limit`.
  async queryLog(limit = 500) {
    const data = await this.#get(`/control/querylog?limit=${limit}`);
    return (data.data || []).map(normalizeEntry).filter(Boolean);
  }

  // Runtime + configured clients, so we can map an IP to a friendly name / MAC.
  async clients() {
    try {
      const data = await this.#get('/control/clients');
      const byIp = new Map();
      for (const c of data.clients || []) {
        for (const id of c.ids || []) byIp.set(id, { name: c.name, ids: c.ids });
      }
      for (const [ip, info] of Object.entries(data.auto_clients_ids || {})) {
        byIp.set(ip, info);
      }
      return byIp;
    } catch {
      return new Map();
    }
  }
}

function normalizeEntry(e) {
  if (!e || !e.question) return null;
  const tms = Date.parse(e.time);
  if (Number.isNaN(tms)) return null;

  // reason -> simple status
  const reason = e.reason || '';
  let status = 'allowed';
  if (/Filtered|Blocked|Rewrite/i.test(reason)) status = 'blocked';
  else if (e.is_filtered) status = 'filtered';

  const answers = Array.isArray(e.answer) ? e.answer : [];
  const firstAns = answers.find((a) => a && a.value)?.value || '';

  return {
    tms,
    client_ip: e.client || '',
    client_name: (e.client_info && e.client_info.name) || e.client_id || '',
    domain: (e.question.name || '').replace(/\.$/, ''),
    qtype: e.question.type || '',
    answer: String(firstAns),
    status,
    elapsed_ms: parseFloat(e.elapsedMs || e.elapsed || 0) || 0,
  };
}
