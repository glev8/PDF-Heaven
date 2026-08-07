#!/usr/bin/env bash
# One-command startup for the Home Network Dashboard (run this on your Mac).
#
#   cd home-net-dashboard
#   ./start.sh
#
# It boots the whole stack and then tells you the *exact* DNS value to enter,
# so the only manual step left is typing one number into the Deco app.

set -euo pipefail
cd "$(dirname "$0")"

echo "▶ Home Network Dashboard — starting up"
echo

# 1. Docker present?
if ! command -v docker >/dev/null 2>&1; then
  echo "✗ Docker isn't installed. Install Docker Desktop (https://www.docker.com/products/docker-desktop/"
  echo "  or OrbStack: https://orbstack.dev), open it once, then run ./start.sh again."
  exit 1
fi
if ! docker info >/dev/null 2>&1; then
  echo "✗ Docker is installed but not running. Open the Docker Desktop app, wait for it to say"
  echo "  'running', then run ./start.sh again."
  exit 1
fi

# 2. First-run .env
if [ ! -f .env ]; then
  cp .env.example .env
  echo "• Created .env (default passwords — fine for a home LAN; edit if you like)."
fi

# 3. Find this Mac's LAN IP (the value your devices will point their DNS at).
IP=""
for iface in en0 en1 en2; do
  IP=$(ipconfig getifaddr "$iface" 2>/dev/null || true)
  [ -n "$IP" ] && break
done
[ -z "$IP" ] && IP=$(ifconfig 2>/dev/null | awk '/inet /{print $2}' | grep -v '^127' | head -1 || true)

# 4. Boot the stack.
echo "• Building & starting containers (first run pulls images — give it a few minutes)…"
docker compose up -d --build

cat <<EOF

✅ Stack is up.

   Dashboard:        http://localhost:8088
   AdGuard setup:    http://localhost:3000   (do the 4-step first-run wizard once)
   Collector health: http://localhost:4000/api/health

──────────────────────────────────────────────────────────────
 LAST STEP — point your network's DNS at this Mac
──────────────────────────────────────────────────────────────
EOF

if [ -n "$IP" ]; then
  echo
  echo "   👉 This Mac's IP on your network is:   $IP"
  echo
  echo "   Enter that as the DNS server. Two ways:"
  echo
  echo "   • Whole network (Deco app):"
  echo "       More → Advanced → IPv4 → DNS → Custom → Primary DNS = $IP"
  echo "     (Also give this Mac a DHCP reservation: More → Advanced → Address Reservation,"
  echo "      so its IP stays $IP.)"
  echo
  echo "   • Just the kids' phones (most reliable): Wi-Fi settings → Configure DNS →"
  echo "       Manual → set DNS to $IP"
else
  echo "   (Couldn't auto-detect this Mac's IP — find it in System Settings → Wi-Fi →"
  echo "    Details, then use it as the DNS server in the Deco app or per phone.)"
fi

echo
echo "Then open http://localhost:8088 and watch the Live tab."
