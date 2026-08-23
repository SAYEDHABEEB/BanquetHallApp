// src/pages/Calendar.jsx — monthly / weekly calendar view of hall bookings
import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { api } from '../api/client.js';
import { fmtDate } from '../lib/format.js';

function startOfMonth(d) { return new Date(d.getFullYear(), d.getMonth(), 1); }
function endOfMonth(d)   { return new Date(d.getFullYear(), d.getMonth() + 1, 0); }
function fmt(d) { return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; }

export default function Calendar() {
  const [view, setView] = useState('month'); // 'month' | 'week'
  const [cursor, setCursor] = useState(new Date());
  const [hallFilter, setHallFilter] = useState('');

  const { data: halls = [] } = useQuery({ queryKey: ['halls'], queryFn: () => api.get('/halls').then(r => r.data.halls) });

  const range = useMemo(() => {
    if (view === 'month') {
      const s = startOfMonth(cursor);
      const e = endOfMonth(cursor);
      // Pad to full weeks (Sun–Sat)
      const start = new Date(s); start.setDate(s.getDate() - s.getDay());
      const end = new Date(e);   end.setDate(e.getDate() + (6 - e.getDay()));
      return { from: fmt(start), to: fmt(end) };
    } else {
      const s = new Date(cursor); s.setDate(cursor.getDate() - cursor.getDay());
      const e = new Date(s); e.setDate(s.getDate() + 6);
      return { from: fmt(s), to: fmt(e) };
    }
  }, [view, cursor]);

  const { data: events = [] } = useQuery({
    queryKey: ['calendar', range, hallFilter],
    queryFn: () => api.get(`/calendar?from=${range.from}&to=${range.to}${hallFilter ? `&hall_id=${hallFilter}` : ''}`).then(r => r.data.events),
  });

  const days = useMemo(() => {
    if (view !== 'month') return [];
    const start = new Date(range.from);
    const end = new Date(range.to);
    const out = [];
    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      out.push(new Date(d));
    }
    return out;
  }, [range, view]);

  const byDate = useMemo(() => {
    const m = new Map();
    for (const e of events) {
      if (!m.has(e.event_date)) m.set(e.event_date, []);
      m.get(e.event_date).push(e);
    }
    return m;
  }, [events]);

  const headerLabel = view === 'month'
    ? cursor.toLocaleString('default', { month: 'long', year: 'numeric' })
    : `Week of ${range.from}`;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-slate-800">Calendar</h1>
        <div className="flex items-center gap-2">
          <button onClick={() => { const c = new Date(cursor); c.setMonth(c.getMonth() - 1); setCursor(c); }} className="btn-secondary btn-sm"><ChevronLeft className="w-4 h-4"/></button>
          <button onClick={() => setCursor(new Date())} className="btn-secondary btn-sm">Today</button>
          <button onClick={() => { const c = new Date(cursor); c.setMonth(c.getMonth() + 1); setCursor(c); }} className="btn-secondary btn-sm"><ChevronRight className="w-4 h-4"/></button>
          <div className="ml-2 text-sm font-medium">{headerLabel}</div>
        </div>
      </div>

      <div className="card p-3 flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1 text-sm">
          <button onClick={() => setView('month')} className={`btn-sm rounded ${view === 'month' ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-700'}`}>Month</button>
          <button onClick={() => setView('week')}  className={`btn-sm rounded ${view === 'week'  ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-700'}`}>Week</button>
        </div>
        <select value={hallFilter} onChange={(e) => setHallFilter(e.target.value)} className="input max-w-xs">
          <option value="">All halls</option>
          {halls.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
        </select>
        <Link to="/events" className="btn-primary btn-sm ml-auto"><Plus className="w-4 h-4"/> New event</Link>
      </div>

      {view === 'month' ? (
        <div className="card overflow-x-auto">
          <div className="grid grid-cols-7 text-xs text-slate-500 border-b bg-slate-50">
            {['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map((d) => (
              <div key={d} className="px-2 py-2 text-center font-semibold uppercase">{d}</div>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {days.map((d) => {
              const key = fmt(d);
              const list = byDate.get(key) || [];
              const inMonth = d.getMonth() === cursor.getMonth();
              return (
                <div key={key} className={`min-h-[110px] border-b border-r p-1.5 text-xs ${inMonth ? 'bg-white' : 'bg-slate-50'}`}>
                  <div className={`mb-1 ${inMonth ? 'text-slate-700 font-semibold' : 'text-slate-400'}`}>{d.getDate()}</div>
                  {list.slice(0, 3).map((e) => (
                    <Link key={e.id} to={`/events/${e.id}`} className="block truncate rounded px-1.5 py-0.5 mb-0.5 text-white" style={{ background: e.hall_color || '#3b82f6' }}>
                      {e.start_time.slice(0,5)} {e.event_type}
                    </Link>
                  ))}
                  {list.length > 3 && <div className="text-slate-500">+{list.length - 3} more</div>}
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="card overflow-x-auto">
          <div className="grid grid-cols-7">
            {Array.from({ length: 7 }).map((_, i) => {
              const d = new Date(range.from); d.setDate(d.getDate() + i);
              const list = byDate.get(fmt(d)) || [];
              return (
                <div key={i} className="min-h-[280px] border-r p-2">
                  <div className="font-semibold text-sm mb-2">{d.toLocaleDateString('default', { weekday: 'short', day: 'numeric' })}</div>
                  {list.map((e) => (
                    <Link key={e.id} to={`/events/${e.id}`} className="block rounded px-2 py-1 mb-1 text-white text-xs" style={{ background: e.hall_color || '#3b82f6' }}>
                      <div className="font-semibold">{e.start_time.slice(0,5)}–{e.end_time.slice(0,5)}</div>
                      <div className="opacity-90">{e.event_type}</div>
                      <div className="opacity-75">{e.hall_name}</div>
                    </Link>
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
