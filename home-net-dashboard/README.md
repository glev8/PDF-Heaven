# Home Network Dashboard

A local, self-hosted dashboard for **your own** home WiFi. It shows every device on
the network, the domains each one looks up, and when — in real time, with 30 days of
day-by-day, request-by-request history, filtering, and quick search.

Everything runs on one machine (your MacBook). Nothing leaves your network. No cloud.

![stack](https://img.shields.io/badge/runs-100%25%20local-0ea5e9)

---

## What it shows — and what it deliberately does not

**It shows** (all derived from DNS, the way Pi-hole / AdGuard do):
- Every device, auto-classified (iPhone / iPad / Android / Mac / Windows / TV / IoT), with friendly names you can edit.
- Every domain each device resolved, timestamped to the second.
- Which **services** were used (WhatsApp, Telegram, YouTube, TikTok, Instagram, …) and roughly when/how much.
- A live feed, an activity timeline, top domains/devices, and per-device drill-downs.
- Content filtering levers (adult/category blocking, SafeSearch) via AdGuard.

**It does not — and cannot — show the *contents* of encrypted apps.** WhatsApp and
Telegram photos, videos, and messages are end-to-end encrypted; on the network they are
ciphertext. This dashboard reports that a device *contacted* Telegram and how much data
moved, never the media itself. Recovering that content would require putting spyware on
each phone, which this project does not do. If your goal with kids is safety, pair this
with **iOS Screen Time / Google Family Link** and the category filtering below — done
openly. That combination actually protects; packet spying doesn't.

Only point this at a network you own and administer.

---

## The two things only you can do (≈2 minutes, once)

I built all the software. These two steps happen physically on your Mac and can't be done remotely:

### 1. Start the stack
Install [Docker Desktop](https://www.docker.com/products/docker-desktop/) (or [OrbStack](https://orbstack.dev/)) and open it once. Then:

```bash
cd home-net-dashboard
./start.sh
```

**Even easier — no Terminal:** in Finder, double-click **`Start Dashboard.command`**. It
does the same thing in a Terminal window that pops up. (First time only: if macOS blocks
it, right-click → **Open** → **Open** once.)

`start.sh` / the `.command` file checks Docker, creates `.env`, boots everything, and — the
helpful part — **prints your Mac's IP and the exact DNS value to type in step 2.** (If you'd
rather do it by hand: `cp .env.example .env && docker compose up -d`.)

### 2. Point your network's DNS at the Mac
This is what lets the dashboard *see* the other devices. Pick one:

- **Whole network (recommended):** In the **Deco app → More → Advanced → DNS**, set a
  **Custom DNS** to your Mac's LAN IP (find it with `ipconfig getifaddr en0`). Every
  device now resolves through the box automatically.
- **Per phone (no Deco change):** On each phone, set Wi-Fi DNS to the Mac's IP.

> Give your Mac a **DHCP reservation** in the Deco app so its IP doesn't change.

That's it. Open **http://localhost:8088**.

---

## First-run AdGuard setup (once)

1. Open **http://localhost:3000** → run the wizard.
2. Set the **admin interface** to port `80` (inside the container) and DNS to `53`.
3. Choose a username/password — put the **same values** in `.env` as `ADGUARD_USER` / `ADGUARD_PASS`, then `docker compose up -d` again so the collector can read the log.
4. (Recommended) In AdGuard → **Filters → DNS blocklists**, add a family/adult list, and enable **SafeSearch** under **Settings → General**. This is your real parental-control lever.

---

## Ports

| URL | What |
|-----|------|
| http://localhost:8088 | **The dashboard** |
| http://localhost:3000 | AdGuard first-run wizard |
| http://localhost:8055 | AdGuard admin (after setup) |
| http://localhost:4000/api/health | Collector health check |

---

## Architecture

```
 Phones / laptops / TVs
        │  DNS
        ▼
   AdGuard Home ──query log──►  Collector ──►  ClickHouse (30-day TTL)
   (filtering)                  (enrich +          ▲
                                 REST + SSE) ───────┘
                                     │
                                     ▼
                                Dashboard (React)
```

- **AdGuard Home** — DNS server, per-device query log, content filtering.
- **collector** (`/collector`) — polls the log every 3s, tags device type + service/category, writes to ClickHouse, streams live rows over SSE. Serves the REST API.
- **ClickHouse** — request-level store; rows auto-expire after 30 days (`clickhouse/init.sql`).
- **web** (`/web`) — the React dashboard; nginx serves it and proxies `/api`.

## Customizing device names

Edit `collector/devices.yml` (map an IP to a name/type), or just rename devices in the
**Devices** tab — changes take effect live.

## Notes & limits

- The Mac must be **awake and online** to collect. For 24/7 capture, disable App Nap / keep it plugged in, or move the stack to an always-on mini-PC later (same compose file).
- MAC addresses (and thus vendor) are only available if AdGuard can see them; behind a Deco you'll usually classify by hostname — the **Devices** tab lets you fix any label.
- Modern phones randomize MACs; pin a device to a person via a DHCP reservation + a label.
- **Encrypted DNS can bypass this.** iPhones with **iCloud Private Relay** on, or apps using
  their own DoH/DoT, resolve names without asking your DNS — so they won't appear. On the
  phones you want full visibility from, turn **Private Relay off** (Settings → [name] → iCloud
  → Private Relay) and, in AdGuard, enable **Settings → General → Block DoH/known bypass**
  so devices fall back to your DNS. Even then, the content limit above still holds.
