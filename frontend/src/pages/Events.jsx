// src/pages/Events.jsx — list + create
import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';
import toast from 'react-hot-toast';
import { api } from '../api/client.js';
import Modal from '../components/Modal.jsx';
import { StatusBadge, Money } from '../components/Badges.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { fmtDate } from '../lib/format.js';

const empty = { hall_id: '', client_id: '', event_type: 'wedding', event_date: '', start_time: '18:00', end_time: '23:00', guest_count: 100, total_amount: 0, status: 'confirmed', notes: '' };

export default function Events() {
  const qc = useQueryClient();
  const { can } = useAuth();
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(empty);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const { data: { events = [] } = {}, isLoading } = useQuery({
    queryKey: ['events', from, to],
    queryFn: () => api.get(`/events${from ? `?date_from=${from}&date_to=${to}` : ''}`).then((r) => r.data),
  });
  const { data: halls = [] } = useQuery({ queryKey: ['halls'], queryFn: () => api.get('/halls').then((r) => r.data.halls) });
  const { data: clients = [] } = useQuery({ queryKey: ['clients'], queryFn: () => api.get('/clients').then((r) => r.data.clients) });

  const create = useMutation({
    mutationFn: (b) => api.post('/events', b),
    onSuccess: () => { toast.success('Event created'); qc.invalidateQueries({ queryKey: ['events'] }); setShowForm(false); setForm(empty); },
    onError: (e) => toast.error(e.response?.data?.error || 'Failed'),
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Events</h1>
        {can('event.create') && <button onClick={() => setShowForm(true)} className="btn-primary"><Plus className="w-4 h-4"/> New event</button>}
      </div>

      <div className="card p-3 flex flex-wrap items-center gap-2">
        <label className="label">From</label><input type="date" className="input max-w-xs" value={from} onChange={(e) => setFrom(e.target.value)} />
        <label className="label">To</label><input type="date" className="input max-w-xs" value={to} onChange={(e) => setTo(e.target.value)} />
        <button onClick={() => { setFrom(''); setTo(''); }} className="btn-secondary btn-sm">Clear</button>
      </div>

      <div className="card overflow-x-auto">
        <table className="table-base">
          <thead>
            <tr>
              <th>Event #</th><th>Type</th><th>Date</th><th>Time</th><th>Hall</th><th>Client</th><th>Guests</th><th>Amount</th><th>Status</th>
            </tr>
          </thead>
          <tbody>
            {events.map((e) => (
              <tr key={e.id} className="hover:bg-slate-50">
                <td><Link to={`/events/${e.id}`} className="font-medium text-brand-700 hover:underline">{e.event_number}</Link></td>
                <td className="capitalize">{e.event_type}</td>
                <td>{fmtDate(e.event_date)}</td>
                <td className="text-xs">{e.start_time}–{e.end_time}</td>
                <td>{e.hall_name}</td>
                <td>{e.client_name || '—'}</td>
                <td>{e.guest_count}</td>
                <td><Money value={e.total_amount} /></td>
                <td><StatusBadge value={e.status} /></td>
              </tr>
            ))}
            {events.length === 0 && !isLoading && <tr><td colSpan="9" className="text-center text-slate-500 py-6">No events.</td></tr>}
          </tbody>
        </table>
      </div>

      <Modal open={showForm} title="New event" onClose={() => setShowForm(false)} maxWidth="max-w-2xl">
        <form onSubmit={(e) => { e.preventDefault(); create.mutate(form); }} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div><label className="label">Hall *</label>
              <select className="input" value={form.hall_id} onChange={(e) => setForm({...form, hall_id: e.target.value})} required>
                <option value="">—</option>
                {halls.map((h) => <option key={h.id} value={h.id}>{h.name} (cap {h.capacity})</option>)}
              </select>
            </div>
            <div><label className="label">Client</label>
              <select className="input" value={form.client_id} onChange={(e) => setForm({...form, client_id: e.target.value || null})}>
                <option value="">—</option>
                {clients.map((c) => <option key={c.id} value={c.id}>{c.name} {c.phone ? `(${c.phone})` : ''}</option>)}
              </select>
            </div>
            <div><label className="label">Type *</label>
              <select className="input" value={form.event_type} onChange={(e) => setForm({...form, event_type: e.target.value})}>
                {['wedding','birthday','corporate','engagement','reception','other'].map((s) => <option key={s}>{s}</option>)}
              </select>
            </div>
            <div><label className="label">Date *</label><input className="input" type="date" value={form.event_date} onChange={(e) => setForm({...form, event_date: e.target.value})} required /></div>
            <div><label className="label">Start</label><input className="input" type="time" value={form.start_time} onChange={(e) => setForm({...form, start_time: e.target.value})} /></div>
            <div><label className="label">End</label><input className="input" type="time" value={form.end_time} onChange={(e) => setForm({...form, end_time: e.target.value})} /></div>
            <div><label className="label">Guest count *</label><input className="input" type="number" min="1" value={form.guest_count} onChange={(e) => setForm({...form, guest_count: Number(e.target.value)})} required /></div>
            <div><label className="label">Total amount (₹)</label><input className="input" type="number" min="0" value={form.total_amount} onChange={(e) => setForm({...form, total_amount: Number(e.target.value)})} /></div>
            <div className="col-span-2"><label className="label">Notes</label><textarea className="input" rows="2" value={form.notes} onChange={(e) => setForm({...form, notes: e.target.value})} /></div>
          </div>
          <div className="flex gap-2 justify-end">
            <button type="button" onClick={() => setShowForm(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Create</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
