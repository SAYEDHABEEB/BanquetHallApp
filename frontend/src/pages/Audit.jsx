// src/pages/Audit.jsx — audit log viewer
import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api/client.js';
import { fmtDateTime } from '../lib/format.js';

export default function Audit() {
  const [action, setAction] = useState('');
  const [entity, setEntity] = useState('');
  const { data: { logs = [] } = {} } = useQuery({
    queryKey: ['audit', action, entity],
    queryFn: () => api.get(`/audit${action ? `?action=${action}` : ''}${entity ? `&entity_type=${entity}` : ''}`).then((r) => r.data),
  });
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Audit log</h1>
      <div className="card p-3 flex flex-wrap gap-2">
        <input className="input max-w-xs" placeholder="action e.g. event.create" value={action} onChange={(e) => setAction(e.target.value)} />
        <input className="input max-w-xs" placeholder="entity e.g. event" value={entity} onChange={(e) => setEntity(e.target.value)} />
      </div>
      <div className="card overflow-x-auto">
        <table className="table-base">
          <thead><tr><th>When</th><th>Who</th><th>Action</th><th>Entity</th><th>IP</th></tr></thead>
          <tbody>
            {logs.map((l) => (
              <tr key={l.id}>
                <td className="text-xs whitespace-nowrap">{fmtDateTime(l.created_at)}</td>
                <td className="text-xs">{l.user_email || '—'}</td>
                <td className="font-mono text-xs">{l.action}</td>
                <td className="text-xs">{l.entity_type ? `${l.entity_type} ${l.entity_id || ''}` : '—'}</td>
                <td className="text-xs text-slate-500">{l.ip || '—'}</td>
              </tr>
            ))}
            {logs.length === 0 && <tr><td colSpan="5" className="text-center text-slate-500 py-6">No log entries.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
