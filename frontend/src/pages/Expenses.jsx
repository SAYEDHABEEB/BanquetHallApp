// src/pages/Expenses.jsx
import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Link as LinkIcon } from 'lucide-react';
import toast from 'react-hot-toast';
import { Link } from 'react-router-dom';
import { api } from '../api/client.js';
import Modal from '../components/Modal.jsx';
import { Money } from '../components/Badges.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { fmtDate } from '../lib/format.js';

const empty = { event_id: null, vendor_id: null, category: 'catering', description: '', amount: '', incurred_on: new Date().toISOString().slice(0,10), payment_method: 'upi' };

export default function Expenses() {
  const { can } = useAuth();
  const qc = useQueryClient();
  const [show, setShow] = useState(false);
  const [form, setForm] = useState(empty);

  const { data: expenses = [] } = useQuery({ queryKey: ['expenses'], queryFn: () => api.get('/expenses').then((r) => r.data.expenses) });
  const { data: events = [] } = useQuery({ queryKey: ['events'], queryFn: () => api.get('/events').then((r) => r.data.events) });
  const { data: vendors = [] } = useQuery({ queryKey: ['vendors'], queryFn: () => api.get('/vendors').then((r) => r.data.vendors) });

  const save = useMutation({
    mutationFn: (b) => api.post('/expenses', b),
    onSuccess: () => { toast.success('Saved'); qc.invalidateQueries({ queryKey: ['expenses'] }); setShow(false); setForm(empty); },
    onError: (e) => toast.error(e.response?.data?.error || 'Failed'),
  });
  const del = useMutation({
    mutationFn: (id) => api.delete(`/expenses/${id}`),
    onSuccess: () => { toast.success('Deleted'); qc.invalidateQueries({ queryKey: ['expenses'] }); },
  });

  const total = expenses.reduce((s, e) => s + Number(e.amount), 0);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Expenses</h1>
        {can('expense.create') && <button onClick={() => { setForm(empty); setShow(true); }} className="btn-primary"><Plus className="w-4 h-4"/> New expense</button>}
      </div>

      <div className="card p-4">
        <div className="label">Total this view</div>
        <div className="text-2xl font-bold text-red-700"><Money value={total} /></div>
      </div>

      <div className="card overflow-x-auto">
        <table className="table-base">
          <thead><tr><th>Date</th><th>Category</th><th>Description</th><th>Event</th><th>Vendor</th><th className="text-right">Amount</th><th></th></tr></thead>
          <tbody>
            {expenses.map((e) => (
              <tr key={e.id}>
                <td className="text-xs">{fmtDate(e.incurred_on)}</td>
                <td className="capitalize text-xs">{e.category}</td>
                <td>{e.description}</td>
                <td>{e.event_id ? <Link to={`/events/${e.event_id}`} className="text-brand-700 hover:underline inline-flex items-center gap-1"><LinkIcon className="w-3 h-3"/>{e.event_number}</Link> : '—'}</td>
                <td className="text-xs">{e.vendor_name || '—'}</td>
                <td className="text-right text-red-700 font-medium"><Money value={e.amount} /></td>
                <td>{can('expense.delete') && <button onClick={() => { if (confirm('Delete?')) del.mutate(e.id); }} className="btn-danger btn-sm">×</button>}</td>
              </tr>
            ))}
            {expenses.length === 0 && <tr><td colSpan="7" className="text-center text-slate-500 py-6">No expenses.</td></tr>}
          </tbody>
        </table>
      </div>

      <Modal open={show} title="New expense" onClose={() => setShow(false)}>
        <form onSubmit={(e) => { e.preventDefault(); save.mutate({ ...form, amount: Number(form.amount), vendor_id: form.vendor_id || null, event_id: form.event_id || null }); }} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div><label className="label">Category *</label>
              <select className="input" value={form.category} onChange={(e) => setForm({...form, category: e.target.value})}>
                {['catering','decoration','staff','utility','rent','transport','music','photography','flowers','security','other'].map((s) => <option key={s}>{s}</option>)}
              </select>
            </div>
            <div><label className="label">Date *</label><input className="input" type="date" value={form.incurred_on} onChange={(e) => setForm({...form, incurred_on: e.target.value})} required /></div>
            <div className="col-span-2"><label className="label">Description *</label><input className="input" value={form.description} onChange={(e) => setForm({...form, description: e.target.value})} required /></div>
            <div><label className="label">Amount *</label><input className="input" type="number" min="0" value={form.amount} onChange={(e) => setForm({...form, amount: e.target.value})} required /></div>
            <div><label className="label">Method</label>
              <select className="input" value={form.payment_method || ''} onChange={(e) => setForm({...form, payment_method: e.target.value || null})}>
                <option value="">—</option>
                {['cash','upi','card','bank_transfer','cheque','other'].map((s) => <option key={s}>{s}</option>)}
              </select>
            </div>
            <div><label className="label">Event (optional)</label>
              <select className="input" value={form.event_id || ''} onChange={(e) => setForm({...form, event_id: e.target.value || null})}>
                <option value="">—</option>
                {events.map((ev) => <option key={ev.id} value={ev.id}>{ev.event_number} · {ev.event_type}</option>)}
              </select>
            </div>
            <div><label className="label">Vendor (optional)</label>
              <select className="input" value={form.vendor_id || ''} onChange={(e) => setForm({...form, vendor_id: e.target.value || null})}>
                <option value="">—</option>
                {vendors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
              </select>
            </div>
          </div>
          <div className="flex gap-2 justify-end">
            <button type="button" onClick={() => setShow(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Save</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
