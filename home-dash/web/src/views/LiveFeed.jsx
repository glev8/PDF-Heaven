import React, { useEffect, useRef, useState } from 'react';
import { subscribeLive } from '../api.js';
import { fmtClock, deviceIcon, categoryColor } from '../util.js';

export default function LiveFeed() {
  const [rows, setRows] = useState([]);
  const [paused, setPaused] = useState(false);
  const [filter, setFilter] = useState('');
  const pausedRef = useRef(paused);
  pausedRef.current = paused;

  useEffect(() => {
    const unsub = subscribeLive((row) => {
      if (pausedRef.current) return;
      setRows((prev) => [row, ...prev].slice(0, 300));
    });
    return unsub;
  }, []);

  const shown = rows.filter((r) =>
    !filter ||
    r.domain?.toLowerCase().includes(filter.toLowerCase()) ||
    r.device_name?.toLowerCase().includes(filter.toLowerCase())
  );

  return (
    <div className="view">
      <header className="view-head">
        <h1>Live feed</h1>
        <div className="live-controls">
          <input
            className="search"
            placeholder="Filter live…"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
          <button className={paused ? 'btn' : 'btn active'} onClick={() => setPaused((p) => !p)}>
            {paused ? '▶ Resume' : '⏸ Pause'}
          </button>
          <span className={`pulse ${paused ? 'off' : ''}`} />
        </div>
      </header>

      <div className="feed">
        {shown.length === 0 && (
          <div className="empty">
            Waiting for requests… once devices resolve DNS through this box, they’ll stream here in real time.
          </div>
        )}
        {shown.map((r, i) => (
          <div className="feed-row" key={`${r.tms}-${i}`}>
            <span className="feed-time">{fmtClock(r.tms)}</span>
            <span className="feed-device">{deviceIcon(r.device_type)} {r.device_name}</span>
            <span className="feed-domain">{r.domain}</span>
            {r.service && (
              <span className="chip" style={{ borderColor: categoryColor(r.category), color: categoryColor(r.category) }}>
                {r.service}
              </span>
            )}
            <span className={`status ${r.status}`}>{r.status}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
