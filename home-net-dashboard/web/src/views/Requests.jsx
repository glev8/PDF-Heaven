import React, { useEffect, useState } from 'react';
import { api } from '../api.js';
import { fmtTime, deviceIcon, categoryColor } from '../util.js';

const TYPES = ['', 'iPhone', 'iPad', 'Android', 'Mac', 'Windows', 'TV', 'Console', 'IoT', 'Unknown'];
const CATS = ['', 'messaging', 'social', 'video', 'audio', 'games', 'adult', 'ads', 'other'];
const RANGES = [
  { id: '6h', label: 'Last 6h', ms: 6 * 3600e3 },
  { id: '24h', label: 'Last 24h', ms: 24 * 3600e3 },
  { id: '7d', label: 'Last 7d', ms: 7 * 24 * 3600e3 },
  { id: '30d', label: 'Last 30d', ms: 30 * 24 * 3600e3 },
];

export default function Requests() {
  const [f, setF] = useState({ q: '', type: '', category: '', status: '', range: '24h' });
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [devices, setDevices] = useState([]);
  const [device, setDevice] = useState('');

  useEffect(() => { api.devices().then(setDevices).catch(() => {}); }, []);

  useEffect(() => {
    setLoading(true);
    const range = RANGES.find((r) => r.id === f.range);
    const to = Date.now();
    api.requests({
      q: f.q, type: f.type, category: f.category, status: f.status,
      device, from: to - range.ms, to, limit: 500,
    })
      .then(setRows)
      .catch(() => setRows([]))
      .finally(() => setLoading(false));
  }, [f, device]);

  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));

  return (
    <div className="view">
      <header className="view-head"><h1>Requests</h1></header>

      <div className="filters">
        <input className="search grow" placeholder="Search domain or device…" value={f.q} onChange={set('q')} />
        <select value={device} onChange={(e) => setDevice(e.target.value)}>
          <option value="">All devices</option>
          {devices.map((d) => (
            <option key={d.client_id} value={d.client_id}>{d.device_name}</option>
          ))}
        </select>
        <select value={f.type} onChange={set('type')}>
          {TYPES.map((t) => <option key={t} value={t}>{t || 'All types'}</option>)}
        </select>
        <select value={f.category} onChange={set('category')}>
          {CATS.map((c) => <option key={c} value={c}>{c || 'All categories'}</option>)}
        </select>
        <select value={f.status} onChange={set('status')}>
          <option value="">Any status</option>
          <option value="allowed">Allowed</option>
          <option value="blocked">Blocked</option>
          <option value="filtered">Filtered</option>
        </select>
        <select value={f.range} onChange={set('range')}>
          {RANGES.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
        </select>
      </div>

      <div className="table-wrap">
        <table className="tbl">
          <thead>
            <tr><th>Time</th><th>Device</th><th>Domain</th><th>Service</th><th>Type</th><th>Status</th></tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                <td className="mono dim">{fmtTime(r.tms)}</td>
                <td>{deviceIcon(r.device_type)} {r.device_name}</td>
                <td className="mono">{r.domain}</td>
                <td>{r.service && (
                  <span className="chip" style={{ borderColor: categoryColor(r.category), color: categoryColor(r.category) }}>
                    {r.service}
                  </span>
                )}</td>
                <td className="dim">{r.qtype}</td>
                <td><span className={`status ${r.status}`}>{r.status}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
        {!loading && rows.length === 0 && <div className="empty">No matching requests in this window.</div>}
        {loading && <div className="empty">Loading…</div>}
      </div>
      <div className="result-count">{rows.length} rows{rows.length === 500 ? ' (capped — narrow the filters)' : ''}</div>
    </div>
  );
}
