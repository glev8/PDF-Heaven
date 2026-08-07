-- Schema for the home network dashboard.
-- Request-level DNS history with a 30-day rolling window (older rows auto-drop).

CREATE DATABASE IF NOT EXISTS netmon;

-- One row per DNS request seen by AdGuard Home.
CREATE TABLE IF NOT EXISTS netmon.dns_requests
(
    ts            DateTime64(3),                 -- when the request happened (ms precision)
    client_ip     String,                        -- device IP on your LAN
    client_id     String,                        -- stable id we key a device on (mac if known, else ip)
    device_name   String,                        -- friendly / hostname
    device_type   LowCardinality(String),        -- iPhone / iPad / Android / Mac / Windows / TV / IoT / Unknown
    os            LowCardinality(String),         -- iOS / Android / macOS / Windows / ...
    vendor        String,                        -- MAC OUI vendor when available
    domain        String,                        -- the queried domain
    service       LowCardinality(String),         -- WhatsApp / Telegram / YouTube / Instagram / ... (best-effort)
    category      LowCardinality(String),         -- social / video / messaging / adult / ads / other
    qtype         LowCardinality(String),         -- A / AAAA / HTTPS / ...
    answer        String,                        -- resolved answer (first record)
    status        LowCardinality(String),         -- allowed / blocked / filtered
    elapsed_ms    Float32
)
ENGINE = MergeTree
PARTITION BY toDate(ts)
ORDER BY (client_id, ts, domain)
TTL toDateTime(ts) + INTERVAL 30 DAY
SETTINGS index_granularity = 8192;

-- Device identity / friendly-name overrides (editable from the dashboard).
CREATE TABLE IF NOT EXISTS netmon.devices
(
    client_id     String,
    ip            String,
    mac           String,
    friendly_name String,
    device_type   String,
    os            String,
    vendor        String,
    first_seen    DateTime64(3),
    last_seen     DateTime64(3),
    updated_at    DateTime64(3) DEFAULT now64(3)
)
ENGINE = ReplacingMergeTree(updated_at)
ORDER BY client_id;

-- Convenience view: per-device rollup over the retained window.
CREATE VIEW IF NOT EXISTS netmon.device_summary AS
SELECT
    client_id,
    any(device_name)  AS device_name,
    any(device_type)  AS device_type,
    any(os)           AS os,
    any(vendor)       AS vendor,
    any(client_ip)    AS client_ip,
    count()           AS requests,
    uniqExact(domain) AS unique_domains,
    min(ts)           AS first_seen,
    max(ts)           AS last_seen
FROM netmon.dns_requests
GROUP BY client_id;
