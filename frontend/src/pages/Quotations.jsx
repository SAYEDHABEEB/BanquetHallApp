// src/pages/Quotations.jsx — list + create
import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Plus, Send, Eye } from 'lucide-react';
import toast from 'react-hot-toast';
import { api } from '../api/client.js';
import Modal from '../components/Modal.jsx';
import { StatusBadge, Money } from '../components/Badges.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { fmtDate } from '../lib/format.js';

const empty = { lead_id: '', client_id: '', hall_id: '', event_type: 'wedding', event_date: '', guest_count: 100, valid_until: '', notes: '', terms: '50% advance to confirm, balance before event.', items: [] };

export default function Quotations() {
  const { can } = useAuth();
  const qc = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(empty);

  const { data: { quotations = [] } = {} } = useQuery({ queryKey: ['quotations'], queryFn: () => api.get('/quotations').then((r) => r.data.quotations) });
  const { data: leads = [] } = useQuery({ queryKey: ['leads'], queryFn: () => api.get('/leads?status=qualified').then((r) => r.data.leads) });
  const { data: clients = [] } = useQuery({ queryKey: ['clients'], queryFn: () => api.get('/clients').then((r) => r.data.clients) });
  const { data: halls = [] } = useQuery({ queryKey: ['halls'], queryFn: () => api.get('/halls').then((r) => r.data.halls) });

  const create = useMutation({
    mutationFn: (b) => api.post('/quotations', b),
    onSuccess: () => { toast.success('Quotation created'); qc.invalidateQueries({ queryKey: ['quotations'] }); setShowForm(false); setForm(empty); },
    onError: (e) => toast.error(e.response?.data?.error || 'Failed'),
  });
  const send = useMutation({
    mutationFn: (id) => api.post(`/quotations/${id}/send`),
    onSuccess: () => { toast.success('Marked as sent (WhatsApp sim)'); qc.invalidateQueries({ queryKey: ['quotations'] }); qc.invalidateQueries({ queryKey: ['notifications'] }); },
  });

  function addItem() {
    setForm({ ...form, items: [...form.items, { description: '', qty: 1, unit_price: 0, tax_rate: 0.18, sort_order: form.items.length + 1 }] });
  }
  function updateItem(i, k, v) {
    const items = [...form.items]; items[i] = { ...items[i], [k]: v }; setForm({ ...form, items });
  }
  function removeItem(i) {
    setForm({ ...form, items: form.items.filter((_, idx) => idx !== i) });
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Quotations</h1>
        {can('quotation.create') && <button onClick={() => setShowForm(true)} className="btn-primary"><Plus className="w-4 h-4"/> New quotation</button>}
      </div>

      <div className="card overflow-x-auto">
        <table className="table-base">
          <thead>
            <tr><th>Quote #</th><th>Lead / Client</th><th>Event</th><th>Date</th><th>Total</th><th>Status</th><th></th></tr>
          </thead>
          <tbody>
            {quotations.map((q) => (
              <tr key={q.id}>
                <td><Link to={`/quotations/${q.id}`} className="font-medium text-brand-700 hover:underline">{q.quote_number}</Link></td>
                <td>{q.lead_name || q.client_name || '—'}</td>
                <td className="capitalize">{q.event_type || '—'}</td>
                <td>{q.event_date ? fmtDate(q.event_date) : '—'}</td>
                <td><Money value={q.grand_total} /></td>
                <td><StatusBadge value={q.status} /></td>
                <td className="flex gap-1">
                  <Link to={`/quotations/${q.id}`} className="btn-secondary btn-sm"><Eye className="w-3 h-3"/></Link>
                  {can('quotation.update') && q.status === 'draft' && <button onClick={() => send.mutate(q.id)} className="btn-primary btn-sm"><Send className="w-3 h-3"/></button>}
                </td>
              </tr>
            ))}
            {quotations.length === 0 && <tr><td colSpan="7" className="text-center text-slate-500 py-6">No quotations.</td></tr>}
          </tbody>
        </table>
      </div>

      <Modal open={showForm} title="New quotation" onClose={() => setShowForm(false)} maxWidth="max-w-3xl">
        <form onSubmit={(e) => { e.preventDefault(); create.mutate({ ...form, guest_count: Number(form.guest_count), items: form.items.map((i) => ({ ...i, qty: Number(i.qty), unit_price: Number(i.unit_price), tax_rate: Number(i.tax_rate) })) }); }} className="space-y-3">
          <div className="grid grid-cols-3 gap-3">
            <div><label className="label">Lead (optional)</label>
              <select className="input" value={form.lead_id} onChange={(e) => setForm({...form, lead_id: e.target.value || null})}>
                <option value="">—</option>
                {leads.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
              </select>
            </div>
            <div><label className="label">Client</label>
              <select className="input" value={form.client_id} onChange={(e) => setForm({...form, client_id: e.target.value || null})}>
                <option value="">—</option>
                {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div><label className="label">Hall</label>
              <select className="input" value={form.hall_id} onChange={(e) => setForm({...form, hall_id: e.target.value || null})}>
                <option value="">—</option>
                {halls.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
              </select>
            </div>
            <div><label className="label">Event type</label>
              <select className="input" value={form.event_type} onChange={(e) => setForm({...form, event_type: e.target.value})}>
                {['wedding','birthday','corporate','engagement','reception','other'].map((s) => <option key={s}>{s}</option>)}
              </select>
            </div>
            <div><label className="label">Event date</label><input className="input" type="date" value={form.event_date} onChange={(e) => setForm({...form, event_date: e.target.value})} /></div>
            <div><label className="label">Guests</label><input className="input" type="number" min="1" value={form.guest_count} onChange={(e) => setForm({...form, guest_count: e.target.value})} /></div>
            <div className="col-span-3"><label className="label">Valid until</label><input className="input" type="date" value={form.valid_until} onChange={(e) => setForm({...form, valid_until: e.target.value})} /></div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="label mb-0">Line items</label>
              <button type="button" onClick={addItem} className="btn-secondary btn-sm"><Plus className="w-3 h-3"/> Add item</button>
            </div>
            {form.items.map((it, i) => (
              <div key={i} className="grid grid-cols-12 gap-1 mb-1">
                <input className="input col-span-5" placeholder="Description" value={it.description} onChange={(e) => updateItem(i, 'description', e.target.value)} />
                <input className="input col-span-2" type="number" min="0" step="0.01" placeholder="Qty" value={it.qty} onChange={(e) => updateItem(i, 'qty', e.target.value)} />
                <input className="input col-span-2" type="number" min="0" step="0.01" placeholder="Unit ₹" value={it.unit_price} onChange={(e) => updateItem(i, 'unit_price', e.target.value)} />
                <input className="input col-span-2" type="number" min="0" max="1" step="0.01" placeholder="Tax 0.18" value={it.tax_rate} onChange={(e) => updateItem(i, 'tax_rate', e.target.value)} />
                <button type="button" onClick={() => removeItem(i)} className="btn-danger btn-sm col-span-1">×</button>
              </div>
            ))}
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
