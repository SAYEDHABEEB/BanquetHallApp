// src/pages/Dashboard.jsx — analytics summary
import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Calendar, IndianRupee, TrendingUp, Users, AlertCircle, Building2, Activity, Sparkles } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, PieChart, Pie, Cell, Legend } from 'recharts';
import { Link } from 'react-router-dom';
import { api } from '../api/client.js';
import { Money } from '../components/Badges.jsx';
import { fmtDate } from '../lib/format.js';

const PIE_COLORS = ['#8b5cf6', '#3b82f6', '#10b981', '#f59e0b', '#ef4444'];

export default function Dashboard() {
  const { data, isLoading } = useQuery({
    queryKey: ['dashboard'],
    queryFn: () => api.get('/analytics/dashboard').then((r) => r.data),
  });
  const { data: rev } = useQuery({
    queryKey: ['revenue', 'month'],
    queryFn: () => api.get('/analytics/revenue?period=month').then((r) => r.data),
  });

  if (isLoading) return <div className="text-slate-500">Loading…</div>;
  const d = data;

  const stats = [
    { label: 'Events this month', value: d.events_this_month, icon: Calendar, color: 'bg-blue-500' },
    { label: 'Revenue (month)',   value: <Money value={d.revenue_this_month} />, icon: IndianRupee, color: 'bg-green-500' },
    { label: 'Profit (month)',    value: <Money value={d.profit_this_month} />,  icon: TrendingUp, color: 'bg-purple-500' },
    { label: 'Active leads',      value: d.active_leads, icon: Users, color: 'bg-amber-500' },
    { label: 'Upcoming events',   value: d.upcoming_events, icon: Sparkles, color: 'bg-pink-500' },
    { label: 'Pending payments',  value: <Money value={d.costs_this_month - d.revenue_this_month >= 0 ? d.pending_payments_total || 0 : 0} />, icon: AlertCircle, color: 'bg-red-500' },
  ];

  const revSeries = (rev?.series || []).map((r) => ({
    name: r.bucket?.slice(0, 7),
    revenue: Number(r.total),
  }));

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-800">Dashboard</h1>
        <div className="text-xs text-slate-500">Plan: <span className="font-semibold text-brand-700 uppercase">{d.plan?.id || 'free'}</span></div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        {stats.map((s, i) => {
          const Icon = s.icon;
          return (
            <div key={i} className="card p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-500 uppercase tracking-wide">{s.label}</span>
                <div className={`w-8 h-8 rounded ${s.color} text-white flex items-center justify-center`}>
                  <Icon className="w-4 h-4" />
                </div>
              </div>
              <div className="text-2xl font-bold mt-2 text-slate-800">{s.value}</div>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="card p-4 lg:col-span-2">
          <h2 className="font-semibold text-slate-700 mb-3">Revenue (last months)</h2>
          {revSeries.length === 0 ? (
            <p className="text-sm text-slate-500">No revenue data yet.</p>
          ) : (
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={revSeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" fontSize={11} />
                <YAxis fontSize={11} />
                <Tooltip formatter={(v) => `₹${Number(v).toLocaleString('en-IN')}`} />
                <Bar dataKey="revenue" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        <div className="card p-4">
          <h2 className="font-semibold text-slate-700 mb-3 flex items-center gap-2"><Building2 className="w-4 h-4"/> Hall utilization (this month)</h2>
          {(d.hall_stats || []).length === 0 ? (
            <p className="text-sm text-slate-500">No halls yet.</p>
          ) : (
            <ResponsiveContainer width="100%" height={240}>
              <PieChart>
                <Pie data={d.hall_stats} dataKey="bookings" nameKey="name" cx="50%" cy="50%" outerRadius={70} label={(e) => e.name}>
                  {d.hall_stats.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                </Pie>
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
              </PieChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="card p-4">
          <h2 className="font-semibold text-slate-700 mb-3">Upcoming events (next 7 days)</h2>
          {(d.upcoming_list || []).length === 0 ? (
            <p className="text-sm text-slate-500">No upcoming events.</p>
          ) : (
            <ul className="divide-y">
              {d.upcoming_list.map((e) => (
                <li key={e.id} className="py-2 flex items-center justify-between">
                  <div>
                    <div className="font-medium">{e.event_type} · {e.event_number}</div>
                    <div className="text-xs text-slate-500">{e.hall_name} · {e.client_name}</div>
                  </div>
                  <div className="text-sm text-slate-700">{fmtDate(e.event_date)} {e.start_time}</div>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="card p-4">
          <h2 className="font-semibold text-slate-700 mb-3">Top clients</h2>
          {(d.top_clients || []).length === 0 ? (
            <p className="text-sm text-slate-500">No paying clients yet.</p>
          ) : (
            <ul className="divide-y">
              {d.top_clients.map((c) => (
                <li key={c.id} className="py-2 flex items-center justify-between">
                  <div>
                    <div className="font-medium">{c.name}</div>
                    <div className="text-xs text-slate-500">{c.events} event(s)</div>
                  </div>
                  <div className="text-sm font-semibold text-green-700"><Money value={c.revenue} /></div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
