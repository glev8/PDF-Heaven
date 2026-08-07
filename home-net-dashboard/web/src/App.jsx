import React, { useState } from 'react';
import Overview from './views/Overview.jsx';
import LiveFeed from './views/LiveFeed.jsx';
import Requests from './views/Requests.jsx';
import Devices from './views/Devices.jsx';

const TABS = [
  { id: 'overview', label: 'Overview', icon: '📊' },
  { id: 'live', label: 'Live', icon: '🔴' },
  { id: 'requests', label: 'Requests', icon: '🔎' },
  { id: 'devices', label: 'Devices', icon: '📱' },
];

export default function App() {
  const [tab, setTab] = useState('overview');

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-dot" />
          <div>
            <div className="brand-title">Home Network</div>
            <div className="brand-sub">local dashboard</div>
          </div>
        </div>
        <nav>
          {TABS.map((t) => (
            <button
              key={t.id}
              className={`nav-item ${tab === t.id ? 'active' : ''}`}
              onClick={() => setTab(t.id)}
            >
              <span className="nav-icon">{t.icon}</span>
              {t.label}
            </button>
          ))}
        </nav>
        <div className="sidebar-foot">
          <div className="foot-note">Shows devices, domains &amp; timing.</div>
          <div className="foot-note dim">Encrypted message content is not captured.</div>
        </div>
      </aside>

      <main className="main">
        {tab === 'overview' && <Overview />}
        {tab === 'live' && <LiveFeed />}
        {tab === 'requests' && <Requests />}
        {tab === 'devices' && <Devices />}
      </main>
    </div>
  );
}
