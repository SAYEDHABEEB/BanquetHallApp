// src/pages/Leads.jsx — CRM pipeline list
import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Plus, Search, Edit2, Trash2, Phone, Mail, Calendar as CalIcon } from 'lucide-react';
import toast from 'react-hot-toast';
import { api } from '../api/client.js';
import Modal from '../components/Modal.jsx';
import { StatusBadge } from '../components/Badges.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { Money } from '../components/Badges.jsx';
import { fmtDate } from '../lib/format.js';

const STATUSES = ['new','contacted','qualified','quoted','won','lost'];
const SOURCES = ['walk-in','website','instagram','referral','phone','other'];

const empty = { name: '', phone: '', email: '', source: 'walk-in', event_type: '', event_date: '', guest_count: '', budget_inr: '', hall_id: '', status: 'new', notes: '', follow_up_at: '' };

export default function Leads() {
  const qc = useQueryClient();
  const { can } = useAuth();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [editing, setEditing] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(empty);

  const { data: { leads = [], summary = {} } = {}, isLoading } = useQuery({
    queryKey: ['leads', search, status],
    queryFn: () => api.get(`/leads?${search ? `search=${encodeURIComponent(search)}&` : ''}${status ? `status=${status}` : ''}`).then((r) => r.data),
  });
  const { data: halls = [] } = useQuery({ queryKey: ['halls'], queryFn: () => api.get('/halls').then((r) => r.data.halls) });

  const create = useMutation({
    mutationFn: (b) => api.post('/leads', b),
    onSuccess: () => { toast.success('Lead created'); qc.invalidateQueries({ queryKey: ['leads'] }); setShowForm(false); setForm(empty); },
    onError: (e) => toast.error(e.response?.data?.error || 'Failed'),
  });
  const update = useMutation({
    mutationFn: ({ id, ...b }) => api.patch(`/leads/${id}`, b),
    onSuccess: () => { toast.success('Lead updated'); qc.invalidateQueries({ queryKey: ['leads'] }); setEditing(null); },
    onError: (e) => toast.error(e.response?.data?.error || 'Failed'),
  });
  const remove = useMutation({
    mutationFn: (id) => api.delete(`/leads/${id}`),
    onSuccess: () => { toast.success('Lead deleted'); qc.invalidateQueries({ queryKey: ['leads'] }); },
    onError: (e) => toast.error(e.response?.data?.error || 'Failed'),
  });

  function openEdit(l) {
    setEditing(l);
    setForm({
      name: l.name, phone: l.phone || '', email: l.email || '',
      source: l.source || 'walk-in', event_type: l.event_type || '',
      event_date: l.event_date || '', guest_count: l.guest_count || '',
      budget_inr: l.budget_inr || '', hall_id: l.hall_id || '',
      status: l.status, notes: l.notes || '',
      follow_up_at: l.follow_up_at ? l.follow_up_at.slice(0,16) : '',
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-slate-800">Leads</h1>
        {can('lead.create') && (
          <button onClick={() => { setForm(empty); setShowForm(true); }} className="btn-primary"><Plus className="w-4 h-4"/> New lead</button>
        )}
      </div>

      <div className="grid grid-cols-3 md:grid-cols-6 gap-2">
        {STATUSES.map((s) => (
          <div key={s} className="card p-3 text-center">
            <div className="text-xs uppercase text-slate-500">{s}</div>
            <div className="text-2xl font-bold text-slate-800">{summary[s] || 0}</div>
          </div>
        ))}
      </div>

      <div className="card p-3 flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-2 top-2.5" />
          <input className="input pl-8" placeholder="Search name / phone" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <select className="input max-w-xs" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          {STATUSES.map((s) => <option key={s}>{s}</option>)}
        </select>
      </div>

      <div className="card overflow-x-auto">
        <table className="table-base">
          <thead>
            <tr>
              <th>Name</th><th>Contact</th><th>Event</th><th>Date</th><th>Budget</th><th>Hall</th><th>Status</th><th>Follow-up</th><th></th>
            </tr>
          </thead>
          <tbody>
            {leads.map((l) => (
              <tr key={l.id} className="hover:bg-slate-50">
                <td><Link to={`/leads/${l.id}`} className="font-medium text-brand-700 hover:underline">{l.name}</Link></td>
                <td className="text-xs">
                  {l.phone && <div className="flex items-center gap-1"><Phone className="w-3 h-3"/> {l.phone}</div>}
                  {l.email && <div className="flex items-center gap-1 text-slate-500"><Mail className="w-3 h-3"/> {l.email}</div>}
                </td>
                <td className="capitalize">{l.event_type || '—'}</td>
                <td>{l.event_date ? fmtDate(l.event_date) : '—'}</td>
                <td>{l.budget_inr ? <Money value={l.budget_inr} /> : '—'}</td>
                <td>{l.hall_name || '—'}</td>
                <td><StatusBadge value={l.status} /></td>
                <td>{l.follow_up_at ? fmtDate(l.follow_up_at) : '—'}</td>
                <td>
                  <div className="flex gap-1">
                    {can('lead.update') && <button onClick={() => openEdit(l)} className="btn-secondary btn-sm"><Edit2 className="w-3 h-3"/></button>}
                    {can('lead.delete') && <button onClick={() => { if (confirm('Delete?')) remove.mutate(l.id); }} className="btn-danger btn-sm"><Trash2 className="w-3 h-3"/></button>}
                  </div>
                </td>
              </tr>
            ))}
            {leads.length === 0 && !isLoading && <tr><td colSpan="9" className="text-center text-slate-500 py-6">No leads yet.</td></tr>}
          </tbody>
        </table>
      </div>

      <Modal open={showForm || !!editing} title={editing ? 'Edit lead' : 'New lead'} onClose={() => { setShowForm(false); setEditing(null); }}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const body = {
              ...form,
              guest_count: form.guest_count ? Number(form.guest_count) : null,
              budget_inr: form.budget_inr ? Number(form.budget_inr) : null,
              follow_up_at: form.follow_up_at ? new Date(form.follow_up_at).toISOString() : null,
            };
            if (editing) update.mutate({ id: editing.id, ...body });
            else create.mutate(body);
          }}
          className="space-y-3"
        >
          <div className="grid grid-cols-2 gap-3">
            <div><label className="label">Name *</label><input className="input" value={form.name} onChange={(e) => setForm({...form, name: e.target.value})} required /></div>
            <div><label className="label">Phone</label><input className="input" value={form.phone} onChange={(e) => setForm({...form, phone: e.target.value})} /></div>
            <div><label className="label">Email</label><input className="input" type="email" value={form.email} onChange={(e) => setForm({...form, email: e.target.value})} /></div>
            <div><label className="label">Source</label>
              <select className="input" value={form.source} onChange={(e) => setForm({...form, source: e.target.value})}>
                {SOURCES.map((s) => <option key={s}>{s}</option>)}
              </select>
            </div>
            <div><label className="label">Event type</label><input className="input" value={form.event_type} onChange={(e) => setForm({...form, event_type: e.target.value})} placeholder="wedding" /></div>
            <div><label className="label">Event date</label><input className="input" type="date" value={form.event_date} onChange={(e) => setForm({...form, event_date: e.target.value})} /></div>
            <div><label className="label">Guest count</label><input className="input" type="number" min="1" value={form.guest_count} onChange={(e) => setForm({...form, guest_count: e.target.value})} /></div>
            <div><label className="label">Budget (₹)</label><input className="input" type="number" min="0" value={form.budget_inr} onChange={(e) => setForm({...form, budget_inr: e.target.value})} /></div>
            <div><label className="label">Hall</label>
              <select className="input" value={form.hall_id} onChange={(e) => setForm({...form, hall_id: e.target.value || null})}>
                <option value="">—</option>
                {halls.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
              </select>
            </div>
            <div><label className="label">Status</label>
              <select className="input" value={form.status} onChange={(e) => setForm({...form, status: e.target.value})}>
                {STATUSES.map((s) => <option key={s}>{s}</option>)}
              </select>
            </div>
            <div className="col-span-2"><label className="label">Follow-up at</label><input className="input" type="datetime-local" value={form.follow_up_at} onChange={(e) => setForm({...form, follow_up_at: e.target.value})} /></div>
            <div className="col-span-2"><label className="label">Notes</label><textarea className="input" rows="2" value={form.notes} onChange={(e) => setForm({...form, notes: e.target.value})} /></div>
          </div>
          <div className="flex gap-2 justify-end">
            <button type="button" onClick={() => { setShowForm(false); setEditing(null); }} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">{editing ? 'Save' : 'Create'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
