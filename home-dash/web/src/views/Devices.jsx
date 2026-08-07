import React, { useEffect, useState } from 'react';
import { api } from '../api.js';
import { num, fmtTime, deviceIcon } from '../util.js';

const TYPES = ['iPhone', 'iPad', 'Android', 'Mac', 'Windows', 'TV', 'Console', 'IoT', 'Unknown'];

export default function Devices() {
  const [devices, setDevices] = useState([]);
  const [editing, setEditing] = useState(null);
  const [draft, setDraft] = useState({ name: '', type: '' });

  const load = () => api.devices().then(setDevices).catch(() => {});
  useEffect(() => { load(); }, []);

  const startEdit = (d) => {
    setEditing(d.client_id);
    setDraft({ name: d.device_name, type: d.device_type });
  };
  const save = async (id) => {
    await api.renameDevice(id, { name: draft.name, type: draft.type });
    setEditing(null);
    load();
  };

  return (
    <div className="view">
      <header className="view-head"><h1>Devices</h1></header>
      <div className="device-grid">
        {devices.map((d) => (
          <div className="device-card" key={d.client_id}>
            <div className="device-top">
              <span className="device-emoji">{deviceIcon(d.device_type)}</span>
              <div className="device-id">
                {editing === d.client_id ? (
                  <input autoFocus value={draft.name} onChange={(e) => setDraft((s) => ({ ...s, name: e.target.value }))} />
                ) : (
                  <div className="device-name">{d.device_name}</div>
                )}
                <div className="device-ip mono dim">{d.client_ip}{d.vendor ? ` · ${d.vendor}` : ''}</div>
              </div>
            </div>

            <div className="device-meta">
              {editing === d.client_id ? (
                <select value={draft.type} onChange={(e) => setDraft((s) => ({ ...s, type: e.target.value }))}>
                  {TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              ) : (
                <span className="tag">{d.device_type}{d.os ? ` · ${d.os}` : ''}</span>
              )}
            </div>

            <div className="device-stats">
              <div><b>{num(d.requests)}</b><span>requests</span></div>
              <div><b>{num(d.unique_domains)}</b><span>domains</span></div>
            </div>
            <div className="device-seen dim">last seen {fmtTime(d.last_seen)}</div>

            <div className="device-actions">
              {editing === d.client_id ? (
                <>
                  <button className="btn small active" onClick={() => save(d.client_id)}>Save</button>
                  <button className="btn small" onClick={() => setEditing(null)}>Cancel</button>
                </>
              ) : (
                <button className="btn small" onClick={() => startEdit(d)}>Rename</button>
              )}
            </div>
          </div>
        ))}
        {devices.length === 0 && <div className="empty">No devices seen yet.</div>}
      </div>
    </div>
  );
}
