// src/pages/Analytics.jsx — deep analytics
import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ResponsiveContainer, LineChart, Line, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Legend } from 'recharts';
import { api } from '../api/client.js';
import { Money } from '../components/Badges.jsx';
import { fmtDate } from '../lib/format.js';

export default function Analytics() {
  const [period, setPeriod] = useState('month');
  const { data: rev }  = useQuery({ queryKey: ['revenue', period], queryFn: () => api.get(`/analytics/revenue?period=${period}`).then((r) => r.data) });
  const { data: prof } = useQuery({ queryKey: ['profit'],          queryFn: () => api.get('/analytics/event-profit').then((r) => r.data) });
  const { data: rep }  = useQuery({ queryKey: ['repeat'],          queryFn: () => api.get('/analytics/repeat-customers').then((r) => r.data) });

  const revSeries = (rev?.series || []).map((r) => ({ name: r.bucket?.slice(0, 7), revenue: Number(r.total) }));
  const profitList = (prof?.events || []).filter((e) => Number(e.revenue) > 0).slice(0, 20);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Analytics</h1>

      <div className="card p-4">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-semibold">Revenue</h3>
          <div className="flex gap-1 text-sm">
            {['month','quarter','year'].map((p) => (
              <button key={p} onClick={() => setPeriod(p)} className={`btn-sm rounded capitalize ${period === p ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-700'}`}>{p}</button>
            ))}
          </div>
        </div>
        {revSeries.length === 0 ? <p className="text-sm text-slate-500">No revenue data.</p> : (
          <ResponsiveContainer width="100%" height={280}>
            <LineChart data={revSeries}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="name" fontSize={11} />
              <YAxis fontSize={11} />
              <Tooltip formatter={(v) => `₹${Number(v).toLocaleString('en-IN')}`} />
              <Line type="monotone" dataKey="revenue" stroke="#8b5cf6" strokeWidth={2} />
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="card p-4">
          <h3 className="font-semibold mb-3">Event profit (revenue − costs)</h3>
          {profitList.length === 0 ? <p className="text-sm text-slate-500">No events yet.</p> : (
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={profitList}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="event_number" fontSize={10} />
                <YAxis fontSize={11} />
                <Tooltip formatter={(v) => `₹${Number(v).toLocaleString('en-IN')}`} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="revenue" fill="#10b981" name="Revenue" />
                <Bar dataKey="costs" fill="#ef4444" name="Costs" />
                <Bar dataKey="profit" fill="#8b5cf6" name="Profit" />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        <div className="card p-4">
          <h3 className="font-semibold mb-3">Repeat customers</h3>
          {rep?.repeat_customers?.length === 0 ? <p className="text-sm text-slate-500">No repeat customers yet.</p> : (
            <table className="table-base">
              <thead><tr><th>Name</th><th>Phone</th><th>Events</th><th className="text-right">Lifetime ₹</th></tr></thead>
              <tbody>
                {rep?.repeat_customers?.map((c) => (
                  <tr key={c.id}>
                    <td className="font-medium">{c.name}</td>
                    <td className="text-xs">{c.phone || '—'}</td>
                    <td>{c.events_count}</td>
                    <td className="text-right text-green-700 font-medium"><Money value={c.lifetime_revenue} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
