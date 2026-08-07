// Home Network Dashboard — collector + API.
//
// Loop: every POLL_INTERVAL_MS, pull the newest AdGuard query-log entries we
// haven't seen, enrich each (device identity + service/category), store them in
// ClickHouse, and push them to any connected live-feed clients.
//
// Also serves the dashboard's REST API and the SSE live stream.

import express from 'express';
import fs from 'node:fs';
import YAML from 'yaml';
import { AdGuardClient } from './adguard.js';
import { makeDb } from './db.js';
import { classifyDevice, classifyDomain } from './enrich.js';

const PORT = Number(process.env.PORT || 4000);
const POLL_INTERVAL_MS = Number(process.env.POLL_INTERVAL_MS || 3000);

const ag = new AdGuardClient({
  url: process.env.ADGUARD_URL || 'http://adguard:80',
  user: process.env.ADGUARD_USER || 'admin',
  pass: process.env.ADGUARD_PASS || 'changeme',
});
const db = makeDb();

// --- Manual device labels (devices.yml) + runtime overrides -----------------
// Maps a client IP (or id) to { name, type }. Dashboard edits update this map.
const manualDevices = new Map();
function loadDevicesFile() {
  try {
    const raw = fs.readFileSync('/app/devices.yml', 'utf8');
    const doc = YAML.parse(raw) || {};
    for (const [key, v] of Object.entries(doc.devices || {})) {
      manualDevices.set(key, typeof v === 'string' ? { name: v } : v);
    }
    console.log(`[collector] loaded ${manualDevices.size} manual device labels`);
  } catch {
    /* no file / empty is fine */
  }
}
loadDevicesFile();

// --- Ingest loop ------------------------------------------------------------
let lastTs = 0;                       // highest ms epoch ingested so far
const seenKeys = new Set();           // de-dupe within the same timestamp window
const sseClients = new Set();

function enrich(entry, clientsByIp) {
  const info = clientsByIp.get(entry.client_ip) || {};
  const manual = manualDevices.get(entry.client_ip) || manualDevices.get(entry.client_name) || {};
  const mac = (info.ids || []).find((id) => /^([0-9a-f]{2}:){5}[0-9a-f]{2}$/i.test(id)) || '';
  const hostname = manual.name || info.name || entry.client_name || '';
  const guess = classifyDevice({ hostname, mac });
  const dom = classifyDomain(entry.domain);

  return {
    ...entry,
    client_id: mac || entry.client_ip,
    device_name: hostname || entry.client_ip,
    device_type: manual.type || guess.device_type,
    os: manual.os || guess.os,
    vendor: guess.vendor,
    service: dom.service,
    category: dom.category,
  };
}

async function poll() {
  try {
    const [entries, clientsByIp] = await Promise.all([ag.queryLog(500), ag.clients()]);
    const fresh = entries
      .filter((e) => e.tms >= lastTs)
      .filter((e) => {
        const k = `${e.tms}|${e.client_ip}|${e.domain}|${e.qtype}`;
        if (seenKeys.has(k)) return false;
        seenKeys.add(k);
        return true;
      })
      .sort((a, b) => a.tms - b.tms)
      .map((e) => enrich(e, clientsByIp));

    if (fresh.length) {
      await db.insertRequests(fresh);
      lastTs = fresh[fresh.length - 1].tms;
      for (const row of fresh) broadcast(row);
      if (seenKeys.size > 5000) seenKeys.clear(); // bound memory; lastTs still guards
      console.log(`[collector] ingested ${fresh.length} (total live clients: ${sseClients.size})`);
    }
  } catch (err) {
    console.error('[collector] poll error:', err.message);
  } finally {
    setTimeout(poll, POLL_INTERVAL_MS);
  }
}

function broadcast(row) {
  const payload = `data: ${JSON.stringify(row)}\n\n`;
  for (const res of sseClients) res.write(payload);
}

// --- API --------------------------------------------------------------------
const app = express();
app.use(express.json());
app.use((_, res, next) => { res.set('Access-Control-Allow-Origin', '*'); next(); });

const toChTime = (v) => {
  if (!v) return null;
  const ms = /^\d+$/.test(String(v)) ? Number(v) : Date.parse(v);
  return Number.isNaN(ms) ? null : new Date(ms).toISOString().replace('T', ' ').replace('Z', '');
};

// Live feed (Server-Sent Events).
app.get('/api/stream', (req, res) => {
  res.set({
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
  });
  res.write(': connected\n\n');
  sseClients.add(res);
  req.on('close', () => sseClients.delete(res));
});

// Request-by-request history with filters.
app.get('/api/requests', async (req, res) => {
  try {
    const { device, type, service, category, status, domain, q } = req.query;
    const from = toChTime(req.query.from);
    const to = toChTime(req.query.to);
    const limit = Math.min(Number(req.query.limit) || 200, 2000);
    const offset = Number(req.query.offset) || 0;

    const where = [];
    const params = {};
    if (from) { where.push('ts >= {from:DateTime64(3)}'); params.from = from; }
    if (to) { where.push('ts <= {to:DateTime64(3)}'); params.to = to; }
    if (device) { where.push('client_id = {device:String}'); params.device = device; }
    if (type) { where.push('device_type = {type:String}'); params.type = type; }
    if (service) { where.push('service = {service:String}'); params.service = service; }
    if (category) { where.push('category = {category:String}'); params.category = category; }
    if (status) { where.push('status = {status:String}'); params.status = status; }
    if (domain) { where.push('domain = {domain:String}'); params.domain = domain; }
    if (q) { where.push('(positionCaseInsensitive(domain, {q:String}) > 0 OR positionCaseInsensitive(device_name, {q:String}) > 0)'); params.q = q; }

    const clause = where.length ? 'WHERE ' + where.join(' AND ') : '';
    const rows = await db.query(
      `SELECT toUnixTimestamp64Milli(ts) AS tms, client_ip, client_id, device_name, device_type, os,
              vendor, domain, service, category, qtype, answer, status, elapsed_ms
       FROM dns_requests ${clause}
       ORDER BY ts DESC
       LIMIT {limit:UInt32} OFFSET {offset:UInt32}`,
      { ...params, limit, offset }
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Per-device rollup.
app.get('/api/devices', async (_req, res) => {
  try {
    const rows = await db.query(
      `SELECT client_id, argMax(device_name, ts) AS device_name, argMax(device_type, ts) AS device_type,
              argMax(os, ts) AS os, argMax(vendor, ts) AS vendor, argMax(client_ip, ts) AS client_ip,
              count() AS requests, uniqExact(domain) AS unique_domains,
              toUnixTimestamp64Milli(min(ts)) AS first_seen, toUnixTimestamp64Milli(max(ts)) AS last_seen
       FROM dns_requests
       GROUP BY client_id
       ORDER BY requests DESC`
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Aggregate stats for the overview + charts.
app.get('/api/stats', async (req, res) => {
  try {
    const from = toChTime(req.query.from) || toChTime(Date.now() - 24 * 3600 * 1000);
    const to = toChTime(req.query.to) || toChTime(Date.now());
    const p = { from, to };
    const w = 'WHERE ts >= {from:DateTime64(3)} AND ts <= {to:DateTime64(3)}';

    const [totals] = await db.query(
      `SELECT count() AS requests, uniqExact(client_id) AS devices, uniqExact(domain) AS domains,
              countIf(status != 'allowed') AS blocked
       FROM dns_requests ${w}`, p);
    const topDomains = await db.query(
      `SELECT domain, count() AS c FROM dns_requests ${w} GROUP BY domain ORDER BY c DESC LIMIT 15`, p);
    const topDevices = await db.query(
      `SELECT client_id, argMax(device_name, ts) AS device_name, count() AS c
       FROM dns_requests ${w} GROUP BY client_id ORDER BY c DESC LIMIT 15`, p);
    const services = await db.query(
      `SELECT service, count() AS c FROM dns_requests ${w} AND service != '' GROUP BY service ORDER BY c DESC LIMIT 15`, p);
    const timeline = await db.query(
      `SELECT toStartOfHour(ts) AS hour, toUnixTimestamp64Milli(toDateTime64(hour, 3)) AS tms, count() AS c
       FROM dns_requests ${w} GROUP BY hour ORDER BY hour`, p);

    res.json({ totals: totals || {}, topDomains, topDevices, services, timeline });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Rename / relabel a device (persists to devices.yml-style in-memory map + ClickHouse).
app.put('/api/devices/:id', async (req, res) => {
  try {
    const { name, type, os } = req.body || {};
    const id = req.params.id;
    manualDevices.set(id, { name, type, os });
    await db.upsertDevice({ client_id: id, friendly_name: name || '', device_type: type || '', os: os || '' });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/health', (_req, res) => res.json({ ok: true, lastTs, liveClients: sseClients.size }));

app.listen(PORT, () => {
  console.log(`[collector] API on :${PORT}, polling AdGuard every ${POLL_INTERVAL_MS}ms`);
  poll();
});
