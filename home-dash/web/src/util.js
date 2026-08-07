export const fmtTime = (ms) =>
  new Date(Number(ms)).toLocaleString(undefined, {
    month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit',
  });

export const fmtClock = (ms) =>
  new Date(Number(ms)).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' });

export const num = (n) => Number(n || 0).toLocaleString();

export const deviceIcon = (type) =>
  ({ iPhone: '📱', iPad: '📲', Android: '🤖', Mac: '💻', Windows: '🖥️', TV: '📺',
     Console: '🎮', IoT: '💡', 'Apple Watch': '⌚' }[type] || '❓');

export const categoryColor = (cat) =>
  ({ messaging: '#38bdf8', social: '#a78bfa', video: '#f472b6', audio: '#34d399',
     games: '#fbbf24', adult: '#ef4444', ads: '#94a3b8', other: '#64748b' }[cat] || '#64748b');

// Common time-range presets -> {from, to} in ms.
export function rangeFor(preset) {
  const to = Date.now();
  const H = 3600 * 1000, D = 24 * H;
  const map = { '1h': H, '6h': 6 * H, '24h': D, '7d': 7 * D, '30d': 30 * D };
  return { from: to - (map[preset] || D), to };
}
