// src/pages/Notifications.jsx — message log
import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api/client.js';
import { StatusBadge } from '../components/Badges.jsx';
import { fmtDateTime } from '../lib/format.js';

export default function Notifications() {
  const [channel, setChannel] = useState('');
  const [status, setStatus] = useState('');
  const { data, isLoading } = useQuery({
    queryKey: ['notifications', channel, status],
    queryFn: () => api.get(`/notifications${channel ? `?channel=${channel}` : ''}${status ? `&status=${status}` : ''}`).then((r) => r.data),
  });
  if (isLoading) return <div className="text-slate-500">Loading…</div>;
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Messages (WhatsApp simulation)</h1>
      <div className="card p-3 text-sm text-slate-600">
        Driver: <span className="font-mono">{data?.driver?.whatsapp}</span> · Brand: {data?.driver?.brand} · From: {data?.driver?.from}
        <span className="block text-xs text-slate-500 mt-1">
          In simulation mode every send is logged to the database. Switch to <code>WHATSAPP_DRIVER=interakt</code> + <code>INTERAKT_API_KEY</code> in <code>.env</code> to go live — no code changes needed.
        </span>
      </div>
      <div className="card p-3 flex items-center gap-2">
        <select className="input max-w-xs" value={channel} onChange={(e) => setChannel(e.target.value)}>
          <option value="">All channels</option>
          <option value="whatsapp">WhatsApp</option>
          <option value="sms">SMS</option>
          <option value="email">Email</option>
          <option value="in_app">In-app</option>
        </select>
        <select className="input max-w-xs" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          <option value="queued">Queued</option>
          <option value="sent">Sent</option>
          <option value="delivered">Delivered</option>
          <option value="read">Read</option>
          <option value="failed">Failed</option>
        </select>
      </div>
      <div className="space-y-2">
        {data?.notifications?.map((n) => (
          <div key={n.id} className="card p-3">
            <div className="flex items-center justify-between mb-1">
              <div className="text-xs text-slate-500">
                <span className="font-mono">{n.template}</span> → <span className="font-mono">{n.recipient}</span> · {n.channel} · {n.driver}
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge value={n.status} />
                <span className="text-xs text-slate-500">{fmtDateTime(n.created_at)}</span>
              </div>
            </div>
            <pre className="text-xs whitespace-pre-wrap text-slate-700 bg-slate-50 p-2 rounded">{n.body}</pre>
            {n.error_message && <div className="text-xs text-red-600 mt-1">Error: {n.error_message}</div>}
          </div>
        ))}
        {(!data?.notifications || data.notifications.length === 0) && <div className="text-slate-500 text-sm">No notifications yet.</div>}
      </div>
    </div>
  );
}
