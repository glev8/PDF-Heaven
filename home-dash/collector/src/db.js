// ClickHouse access: batched inserts for the ingest path, plus the query helpers
// the dashboard API is built on.

import { createClient } from '@clickhouse/client';

export function makeDb() {
  const client = createClient({
    url: process.env.CLICKHOUSE_URL || 'http://clickhouse:8123',
    username: process.env.CLICKHOUSE_USER || 'netmon',
    password: process.env.CLICKHOUSE_PASSWORD || 'netmon',
    database: 'netmon',
  });

  // Format a ms epoch as a ClickHouse DateTime64(3) literal in UTC.
  const fmt = (ms) => new Date(ms).toISOString().replace('T', ' ').replace('Z', '');

  return {
    client,

    async insertRequests(rows) {
      if (!rows.length) return;
      await client.insert({
        table: 'dns_requests',
        format: 'JSONEachRow',
        values: rows.map((r) => ({
          ts: fmt(r.tms),
          client_ip: r.client_ip,
          client_id: r.client_id,
          device_name: r.device_name,
          device_type: r.device_type,
          os: r.os,
          vendor: r.vendor,
          domain: r.domain,
          service: r.service,
          category: r.category,
          qtype: r.qtype,
          answer: r.answer,
          status: r.status,
          elapsed_ms: r.elapsed_ms,
        })),
      });
    },

    async upsertDevice(d) {
      await client.insert({
        table: 'devices',
        format: 'JSONEachRow',
        values: [{
          client_id: d.client_id,
          ip: d.ip || '',
          mac: d.mac || '',
          friendly_name: d.friendly_name || '',
          device_type: d.device_type || '',
          os: d.os || '',
          vendor: d.vendor || '',
          first_seen: fmt(d.first_seen || Date.now()),
          last_seen: fmt(d.last_seen || Date.now()),
          updated_at: fmt(Date.now()),
        }],
      });
    },

    async query(sql, params = {}) {
      const rs = await client.query({ query: sql, query_params: params, format: 'JSONEachRow' });
      return rs.json();
    },
  };
}
