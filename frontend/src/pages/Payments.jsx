// src/pages/Payments.jsx
import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { api } from '../api/client.js';
import { Money } from '../components/Badges.jsx';
import { fmtDateTime } from '../lib/format.js';

export default function Payments() {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const { data: payments = [] } = useQuery({
    queryKey: ['payments', from, to],
    queryFn: () => api.get(`/payments${from ? `?date_from=${from}&date_to=${to}` : ''}`).then((r) => r.data.payments),
  });
  const { data: summary = {} } = useQuery({ queryKey: ['payment-summary'], queryFn: () => api.get('/payments/summary').then((r) => r.data) });

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Payments</h1>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="card p-4"><div className="label">Total collected</div><div className="text-2xl font-bold text-green-700"><Money value={summary.total_collected} /></div></div>
        <div className="card p-4"><div className="label">Pending</div><div className="text-2xl font-bold text-red-700"><Money value={summary.pending} /></div></div>
        <div className="card p-4">
          <div className="label">By method</div>
          <ul className="text-sm mt-1 space-y-0.5">
            {(summary.by_method || []).map((m) => (
              <li key={m.method} className="flex justify-between">
                <span className="capitalize">{m.method} <span className="text-slate-400">({m.count})</span></span>
                <span className="font-medium"><Money value={m.total} /></span>
              </li>
            ))}
            {(summary.by_method || []).length === 0 && <li className="text-slate-500">No payments yet.</li>}
          </ul>
        </div>
      </div>

      <div className="card p-3 flex flex-wrap items-center gap-2">
        <label className="label">From</label><input type="date" className="input max-w-xs" value={from} onChange={(e) => setFrom(e.target.value)} />
        <label className="label">To</label><input type="date" className="input max-w-xs" value={to} onChange={(e) => setTo(e.target.value)} />
        <button onClick={() => { setFrom(''); setTo(''); }} className="btn-secondary btn-sm">Clear</button>
      </div>

      <div className="card overflow-x-auto">
        <table className="table-base">
          <thead><tr><th>When</th><th>Event</th><th>Method</th><th>Reference</th><th className="text-right">Amount</th></tr></thead>
          <tbody>
            {payments.map((p) => (
              <tr key={p.id}>
                <td className="text-xs">{fmtDateTime(p.paid_at)}</td>
                <td><Link to={`/events/${p.event_id}`} className="text-brand-700 hover:underline">{p.event_number}</Link> <span className="text-xs text-slate-500">({p.event_type})</span></td>
                <td className="capitalize">{p.method}</td>
                <td className="text-xs">{p.reference || '—'}</td>
                <td className="text-right text-green-700 font-medium"><Money value={p.amount} /></td>
              </tr>
            ))}
            {payments.length === 0 && <tr><td colSpan="5" className="text-center text-slate-500 py-6">No payments.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
