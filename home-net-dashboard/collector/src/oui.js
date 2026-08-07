// Minimal MAC OUI -> vendor lookup.
//
// A full IEEE OUI database has ~35k entries; for a home network a small table of
// the common consumer vendors covers almost everything you'll see. Extend freely.
// If AdGuard isn't your DHCP server you often won't have a MAC at all — in that
// case vendor stays empty and classification falls back to hostname only.

const OUI = {
  // Apple (small sample of many ranges)
  '00:03:93': 'Apple', '00:0a:27': 'Apple', '00:1b:63': 'Apple', '00:1e:c2': 'Apple',
  '00:25:00': 'Apple', '3c:07:54': 'Apple', '40:cb:c0': 'Apple', '68:96:7b': 'Apple',
  '7c:d1:c3': 'Apple', 'a4:83:e7': 'Apple', 'ac:bc:32': 'Apple', 'f0:18:98': 'Apple',
  // Samsung
  '00:12:fb': 'Samsung', '00:1a:8a': 'Samsung', '34:23:87': 'Samsung', '5c:0a:5b': 'Samsung',
  '78:1f:db': 'Samsung', '8c:77:12': 'Samsung', 'e8:50:8b': 'Samsung',
  // Google
  '3c:5a:b4': 'Google', '54:60:09': 'Google', 'f4:f5:d8': 'Google', 'f8:8f:ca': 'Google',
  // Xiaomi
  '64:09:80': 'Xiaomi', '78:11:dc': 'Xiaomi', 'f8:a4:5f': 'Xiaomi',
  // Huawei
  '00:e0:fc': 'Huawei', '48:7b:6b': 'Huawei', '80:b6:86': 'Huawei',
  // Amazon
  '44:65:0d': 'Amazon technologies', '68:37:e9': 'Amazon technologies', 'fc:65:de': 'Amazon technologies',
  // Roku / TVs
  'b0:a7:37': 'Roku', 'd8:31:34': 'Roku', 'ac:3a:7a': 'Roku',
  'cc:b1:1a': 'Sony', '00:1d:ba': 'Sony',
  '00:1c:62': 'LG Electronics', '10:f9:6f': 'LG Electronics',
  // Intel (laptops)
  '00:1e:64': 'Intel', '34:41:5d': 'Intel', '8c:16:45': 'Intel',
};

export function lookupVendor(mac) {
  if (!mac) return '';
  const norm = mac.toLowerCase().replace(/-/g, ':').trim();
  const prefix = norm.split(':').slice(0, 3).join(':');
  return OUI[prefix] || '';
}
