import React, { useEffect, useState } from 'react';
import {
  ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid,
  BarChart, Bar, Cell,
} from 'recharts';
import { api } from '../api.js';
import { num, fmtClock, categoryColor } from '../util.js';

const RANGES = [
  { id: '1h', label: '1h' }, { id: '6h', label: '6h' }, { id: '24h', label: '24h' },
  { id: '7d', label: '7d' }, { id: '30d', label: '30d' },
];
const MS = { '1h': 3600e3, '6h': 6 * 3600e3, '24h': 24 * 3600e3, '7d': 7 * 24 * 3600e3, '30d': 30 * 24 * 3600e3 };

export default function Overview() {
  const [range, setRange] = useState('24h');
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);

  useEffect(() => {
    let live = true;
    const load = () => {
      const to = Date.now();
      api.stats({ from: to - MS[range], to })
        .then((d) => live && setData(d))
        .catch((e) => live && setErr(e.message));
    };
    load();
    const t = setInterval(load, 10000); // refresh every 10s
    return () => { live = false; clearInterval(t); };
  }, [range]);

  if (err) return <div className="empty">Can’t reach the collector API — is the stack up? ({err})</div>;
  if (!data) return <div className="empty">Loading…</div>;

  const t = data.totals || {};
  const timeline = (data.timeline || []).map((r) => ({ t: Number(r.tms), c: Number(r.c) }));

  return (
    <div className="view">
      <header className="view-head">
        <h1>Overview</h1>
        <div className="range-picker">
          {RANGES.map((r) => (
            <button key={r.id} className={range === r.id ? 'active' : ''} onClick={() => setRange(r.id)}>
              {r.label}
            </button>
          ))}
        </div>
      </header>

      <div className="kpi-row">
        <Kpi label="Requests" value={num(t.requests)} />
        <Kpi label="Active devices" value={num(t.devices)} />
        <Kpi label="Unique domains" value={num(t.domains)} />
        <Kpi label="Blocked / filtered" value={num(t.blocked)} accent="#ef4444" />
      </div>

      <div className="card">
        <div className="card-title">Activity over time</div>
        <ResponsiveContainer width="100%" height={220}>
          <AreaChart data={timeline} margin={{ left: -18, right: 8, top: 8 }}>
            <defs>
              <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#38bdf8" stopOpacity={0.5} />
                <stop offset="100%" stopColor="#38bdf8" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
            <XAxis dataKey="t" tickFormatter={fmtClock} stroke="#475569" fontSize={11} />
            <YAxis stroke="#475569" fontSize={11} />
            <Tooltip
              labelFormatter={(v) => fmtClock(v)}
              contentStyle={{ background: '#0f172a', border: '1px solid #1e293b', borderRadius: 8 }}
            />
            <Area type="monotone" dataKey="c" stroke="#38bdf8" fill="url(#g)" strokeWidth={2} />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      <div className="grid-2">
        <div className="card">
          <div className="card-title">Top domains</div>
          <RankList items={data.topDomains} labelKey="domain" />
        </div>
        <div className="card">
          <div className="card-title">Busiest devices</div>
          <RankList items={data.topDevices} labelKey="device_name" />
        </div>
      </div>

      <div className="card">
        <div className="card-title">Services seen</div>
        <ResponsiveContainer width="100%" height={200}>
          <BarChart data={(data.services || []).map((s) => ({ name: s.service, c: Number(s.c) }))}>
            <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
            <XAxis dataKey="name" stroke="#475569" fontSize={11} interval={0} angle={-20} textAnchor="end" height={60} />
            <YAxis stroke="#475569" fontSize={11} />
            <Tooltip contentStyle={{ background: '#0f172a', border: '1px solid #1e293b', borderRadius: 8 }} />
            <Bar dataKey="c" radius={[4, 4, 0, 0]}>
              {(data.services || []).map((s, i) => (
                <Cell key={i} fill={categoryColor(serviceCat(s.service))} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

function serviceCat(s) {
  const m = { WhatsApp: 'messaging', Telegram: 'messaging', Signal: 'messaging', Discord: 'messaging',
    Instagram: 'social', Snapchat: 'social', Facebook: 'social', 'X/Twitter': 'social', Reddit: 'social',
    YouTube: 'video', TikTok: 'video', Netflix: 'video', Twitch: 'video', Spotify: 'audio',
    Roblox: 'games', Gaming: 'games', Adult: 'adult', 'Ads/Tracking': 'ads' };
  return m[s] || 'other';
}

function Kpi({ label, value, accent }) {
  return (
    <div className="kpi">
      <div className="kpi-value" style={accent ? { color: accent } : undefined}>{value}</div>
      <div className="kpi-label">{label}</div>
    </div>
  );
}

function RankList({ items = [], labelKey }) {
  const max = Math.max(1, ...items.map((i) => Number(i.c)));
  if (!items.length) return <div className="empty small">No data yet.</div>;
  return (
    <div className="ranklist">
      {items.map((it, i) => (
        <div className="rank-row" key={i}>
          <span className="rank-label" title={it[labelKey]}>{it[labelKey] || '—'}</span>
          <span className="rank-bar"><span style={{ width: `${(Number(it.c) / max) * 100}%` }} /></span>
          <span className="rank-count">{num(it.c)}</span>
        </div>
      ))}
    </div>
  );
}
