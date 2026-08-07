// Device + traffic enrichment.
//
// What we can know from DNS alone: the client IP, whatever hostname the client
// advertised, and the domain it looked up. From that we make a best-effort guess
// at device type/OS and tag the domain with a service/category. This is heuristic,
// not ground truth — the dashboard lets you correct any device label by hand.

import { lookupVendor } from './oui.js';

// --- Device type / OS from hostname + vendor -------------------------------

const DEVICE_RULES = [
  { type: 'iPhone',  os: 'iOS',     re: /iphone/i },
  { type: 'iPad',    os: 'iPadOS',  re: /ipad/i },
  { type: 'Apple Watch', os: 'watchOS', re: /watch/i },
  { type: 'Mac',     os: 'macOS',   re: /macbook|imac|mac-?mini|mac-?pro|\bmbp\b|\bmba\b/i },
  { type: 'Android', os: 'Android', re: /android|pixel|galaxy|sm-[a-z]|samsung|oneplus|xiaomi|redmi|poco|huawei|honor|oppo|vivo|realme|nokia|motorola|moto-?g/i },
  { type: 'Windows', os: 'Windows', re: /desktop-|windows|win-?pc|laptop-|dell|hp-?|lenovo|thinkpad/i },
  { type: 'TV',      os: '',        re: /\btv\b|roku|firetv|fire-?stick|chromecast|appletv|apple-?tv|shield|bravia|webos|tizen|vizio/i },
  { type: 'Console', os: '',        re: /xbox|playstation|\bps4\b|\bps5\b|nintendo|switch/i },
  { type: 'IoT',     os: '',        re: /echo|alexa|nest|ring|sonos|hue|shelly|tuya|esp-?|tasmota|printer|camera|cam-?/i },
];

const VENDOR_HINTS = [
  { type: 'iPhone',  os: 'iOS',     re: /apple/i },   // fallback when hostname is opaque
  { type: 'Android', os: 'Android', re: /samsung|google|xiaomi|huawei|oneplus|oppo|vivo|motorola/i },
  { type: 'TV',      os: '',        re: /roku|amazon technologies|sony|lg electronics|tcl/i },
];

export function classifyDevice({ hostname = '', mac = '' }) {
  const vendor = lookupVendor(mac);
  const name = hostname || '';

  for (const r of DEVICE_RULES) {
    if (r.re.test(name)) return { device_type: r.type, os: r.os, vendor };
  }
  for (const r of VENDOR_HINTS) {
    if (vendor && r.re.test(vendor)) return { device_type: r.type, os: r.os, vendor };
  }
  return { device_type: 'Unknown', os: '', vendor };
}

// --- Domain -> service / category ------------------------------------------
// Best-effort. Matches on domain substrings. Order matters (first hit wins).

const SERVICE_RULES = [
  { service: 'WhatsApp',   category: 'messaging', re: /(^|\.)whatsapp\.(net|com)$|(^|\.)whatsapp-cdn|g\.whatsapp/i },
  { service: 'Telegram',   category: 'messaging', re: /(^|\.)telegram\.(org|me)$|(^|\.)t\.me$|(^|\.)telegra\.ph$|(^|\.)tdesktop|(^|\.)telegram-cdn/i },
  { service: 'Signal',     category: 'messaging', re: /(^|\.)signal\.org$|signal-cdn/i },
  { service: 'Messenger',  category: 'messaging', re: /(^|\.)messenger\.com$/i },
  { service: 'Discord',    category: 'messaging', re: /(^|\.)discord(app)?\.(com|gg|media)$/i },
  { service: 'Snapchat',   category: 'social',    re: /(^|\.)snapchat\.com$|sc-cdn|snap-dev/i },
  { service: 'Instagram',  category: 'social',    re: /(^|\.)instagram\.com$|(^|\.)cdninstagram|(^|\.)ig\.me$/i },
  { service: 'TikTok',     category: 'video',     re: /(^|\.)tiktok(v|cdn)?\.com$|(^|\.)tiktokcdn|musical\.ly|byteoversea|ibyteimg/i },
  { service: 'YouTube',    category: 'video',     re: /(^|\.)youtube\.com$|(^|\.)youtu\.be$|(^|\.)googlevideo\.com$|(^|\.)ytimg\.com$/i },
  { service: 'Facebook',   category: 'social',    re: /(^|\.)facebook\.com$|(^|\.)fbcdn\.net$|(^|\.)fb\.(com|me)$/i },
  { service: 'X/Twitter',  category: 'social',    re: /(^|\.)twitter\.com$|(^|\.)x\.com$|(^|\.)twimg\.com$|t\.co$/i },
  { service: 'Reddit',     category: 'social',    re: /(^|\.)reddit\.com$|redd\.it|redditmedia/i },
  { service: 'Netflix',    category: 'video',     re: /(^|\.)netflix\.com$|nflxvideo|nflximg/i },
  { service: 'Twitch',     category: 'video',     re: /(^|\.)twitch\.tv$|ttvnw/i },
  { service: 'Spotify',    category: 'audio',     re: /(^|\.)spotify\.com$|scdn\.co/i },
  { service: 'Roblox',     category: 'games',     re: /(^|\.)roblox\.com$|rbxcdn/i },
  { service: 'Gaming',     category: 'games',     re: /steampowered|epicgames|xboxlive|playstation|nintendo/i },
  { service: 'Ads/Tracking', category: 'ads',    re: /doubleclick|googlesyndication|google-analytics|adservice|scorecardresearch|criteo|taboola|outbrain/i },
];

// Adult content is flagged as a category so it can be surfaced/blocked, without
// storing anything beyond the domain that was already looked up.
const ADULT_RE = /porn|xxx|xvideos|xnxx|xhamster|redtube|youporn|onlyfans|brazzers|adult-|camsoda|chaturbate/i;

export function classifyDomain(domain = '') {
  const d = domain.toLowerCase().replace(/\.$/, '');
  if (ADULT_RE.test(d)) return { service: 'Adult', category: 'adult' };
  for (const r of SERVICE_RULES) {
    if (r.re.test(d)) return { service: r.service, category: r.category };
  }
  return { service: '', category: 'other' };
}
