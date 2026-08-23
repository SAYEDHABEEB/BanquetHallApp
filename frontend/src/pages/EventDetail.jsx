// src/pages/EventDetail.jsx — full event view + record payment + add expense + upload docs
import React, { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, IndianRupee, Plus, Upload, FileText } from 'lucide-react';
import toast from 'react-hot-toast';
import { api } from '../api/client.js';
import { StatusBadge, Money } from '../components/Badges.jsx';
import { fmtDate, fmtTime, fmtDateTime } from '../lib/format.js';
import Modal from '../components/Modal.jsx';
import { useAuth } from '../context/AuthContext.jsx';

export default function EventDetail() {
  const { id } = useParams();
  const { can, user } = useAuth();
  const qc = useQueryClient();
  const [payOpen, setPayOpen] = useState(false);
  const [expOpen, setExpOpen] = useState(false);
  const [pay, setPay] = useState({ amount: '', method: 'upi', reference: '' });
  const [exp, setExp] = useState({ category: 'catering', description: '', amount: '', incurred_on: new Date().toISOString().slice(0,10) });

  const { data, isLoading } = useQuery({
    queryKey: ['event', id],
    queryFn: () => api.get(`/events/${id}`).then((r) => r.data),
  });
  const { data: vendors = [] } = useQuery({ queryKey: ['vendors'], queryFn: () => api.get('/vendors').then((r) => r.data.vendors) });

  const payM = useMutation({
    mutationFn: (b) => api.post('/payments', { event_id: id, ...b }),
    onSuccess: () => { toast.success('Payment recorded'); qc.invalidateQueries({ queryKey: ['event', id] }); setPayOpen(false); setPay({ amount: '', method: 'upi', reference: '' }); },
    onError: (e) => toast.error(e.response?.data?.error || 'Failed'),
  });
  const expM = useMutation({
    mutationFn: (b) => api.post('/expenses', { event_id: id, ...b }),
    onSuccess: () => { toast.success('Expense added'); qc.invalidateQueries({ queryKey: ['event', id] }); setExpOpen(false); setExp({ category: 'catering', description: '', amount: '', incurred_on: new Date().toISOString().slice(0,10) }); },
    onError: (e) => toast.error(e.response?.data?.error || 'Failed'),
  });
  const uploadFile = useMutation({
    mutationFn: ({ file, category }) => {
      const fd = new FormData(); fd.append('file', file); fd.append('category', category); fd.append('event_id', id);
      return api.post('/files/upload', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
    },
    onSuccess: () => { toast.success('File uploaded'); qc.invalidateQueries({ queryKey: ['event', id] }); qc.invalidateQueries({ queryKey: ['files'] }); },
    onError: (e) => toast.error(e.response?.data?.error || 'Failed'),
  });

  if (isLoading) return <div className="text-slate-500">Loading…</div>;
  const { event, payments = [], expenses = [], staff = [] } = data || {};
  if (!event) return <div className="text-slate-500">Not found.</div>;
  const totalPaid = payments.reduce((s, p) => s + Number(p.amount), 0);
  const totalExp = expenses.reduce((s, e) => s + Number(e.amount), 0);
  const balance = Number(event.total_amount || 0) - totalPaid;
  const profit  = Number(event.total_amount || 0) - totalExp;

  return (
    <div className="space-y-4">
      <Link to="/events" className="text-sm text-slate-500 inline-flex items-center gap-1"><ArrowLeft className="w-4 h-4"/> Back to events</Link>
      <div className="card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">{event.event_type} · {event.event_number}</h1>
            <div className="text-sm text-slate-500 mt-1">
              {fmtDate(event.event_date)} · {fmtTime(event.start_time)}–{fmtTime(event.end_time)} · {event.hall_name} · {event.guest_count} guests
            </div>
          </div>
          <StatusBadge value={event.status} />
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-5">
          <div><div className="label">Client</div><div>{event.client_name || '—'} {event.client_phone && <span className="text-xs text-slate-500">({event.client_phone})</span>}</div></div>
          <div><div className="label">Total amount</div><div className="font-semibold"><Money value={event.total_amount} /></div></div>
          <div><div className="label">Paid</div><div className="text-green-700 font-semibold"><Money value={totalPaid} /></div></div>
          <div><div className="label">Balance</div><div className={balance > 0 ? 'text-red-700 font-semibold' : 'text-slate-500'}><Money value={balance} /></div></div>
          <div><div className="label">Expenses</div><div><Money value={totalExp} /></div></div>
          <div><div className="label">Profit (revenue − costs)</div><div className={profit >= 0 ? 'text-green-700 font-semibold' : 'text-red-700 font-semibold'}><Money value={profit} /></div></div>
        </div>

        {event.notes && <div className="mt-4 p-3 bg-slate-50 rounded text-sm whitespace-pre-wrap">{event.notes}</div>}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="card p-4 lg:col-span-2">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-semibold">Payments</h2>
            {can('payment.create') && <button onClick={() => setPayOpen(true)} className="btn-primary btn-sm"><Plus className="w-3 h-3"/> Record payment</button>}
          </div>
          {payments.length === 0 ? <p className="text-sm text-slate-500">No payments yet.</p> : (
            <table className="table-base">
              <thead><tr><th>Date</th><th>Method</th><th>Reference</th><th>Amount</th></tr></thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td className="text-xs">{fmtDateTime(p.paid_at)}</td>
                    <td className="capitalize">{p.method}</td>
                    <td className="text-xs">{p.reference || '—'}</td>
                    <td className="text-green-700 font-medium"><Money value={p.amount} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="card p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-semibold">Expenses</h2>
            {can('expense.create') && <button onClick={() => setExpOpen(true)} className="btn-primary btn-sm"><Plus className="w-3 h-3"/> Add</button>}
          </div>
          {expenses.length === 0 ? <p className="text-sm text-slate-500">No expenses yet.</p> : (
            <ul className="space-y-2">
              {expenses.map((e) => (
                <li key={e.id} className="flex items-center justify-between text-sm border-b pb-1">
                  <div>
                    <div className="font-medium">{e.description}</div>
                    <div className="text-xs text-slate-500 capitalize">{e.category} · {fmtDate(e.incurred_on)}</div>
                  </div>
                  <div className="text-red-700 font-medium"><Money value={e.amount} /></div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="card p-4">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-semibold">Documents</h2>
          {can('file.create') && (
            <label className="btn-secondary btn-sm cursor-pointer">
              <Upload className="w-3 h-3"/> Upload
              <input type="file" className="hidden" onChange={(e) => {
                if (e.target.files[0]) uploadFile.mutate({ file: e.target.files[0], category: 'event_contract' });
              }}/>
            </label>
          )}
        </div>
        <FilesForEvent eventId={id} />
      </div>

      <Modal open={payOpen} title="Record payment" onClose={() => setPayOpen(false)}>
        <form onSubmit={(e) => { e.preventDefault(); payM.mutate({ ...pay, amount: Number(pay.amount) }); }} className="space-y-3">
          <div><label className="label">Amount *</label><input className="input" type="number" min="1" value={pay.amount} onChange={(e) => setPay({...pay, amount: e.target.value})} required /></div>
          <div><label className="label">Method *</label>
            <select className="input" value={pay.method} onChange={(e) => setPay({...pay, method: e.target.value})}>
              {['cash','upi','card','bank_transfer','cheque','other'].map((s) => <option key={s}>{s}</option>)}
            </select>
          </div>
          <div><label className="label">Reference / UPI / cheque #</label><input className="input" value={pay.reference} onChange={(e) => setPay({...pay, reference: e.target.value})} /></div>
          <div className="flex gap-2 justify-end">
            <button type="button" onClick={() => setPayOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Save</button>
          </div>
        </form>
      </Modal>

      <Modal open={expOpen} title="Add expense" onClose={() => setExpOpen(false)}>
        <form onSubmit={(e) => { e.preventDefault(); expM.mutate({ ...exp, amount: Number(exp.amount) }); }} className="space-y-3">
          <div><label className="label">Category</label>
            <select className="input" value={exp.category} onChange={(e) => setExp({...exp, category: e.target.value})}>
              {['catering','decoration','staff','utility','rent','transport','music','photography','flowers','security','other'].map((s) => <option key={s}>{s}</option>)}
            </select>
          </div>
          <div><label className="label">Description *</label><input className="input" value={exp.description} onChange={(e) => setExp({...exp, description: e.target.value})} required /></div>
          <div><label className="label">Amount *</label><input className="input" type="number" min="0" value={exp.amount} onChange={(e) => setExp({...exp, amount: e.target.value})} required /></div>
          <div><label className="label">Vendor (optional)</label>
            <select className="input" value={exp.vendor_id || ''} onChange={(e) => setExp({...exp, vendor_id: e.target.value || null})}>
              <option value="">—</option>
              {vendors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
            </select>
          </div>
          <div><label className="label">Date</label><input className="input" type="date" value={exp.incurred_on} onChange={(e) => setExp({...exp, incurred_on: e.target.value})} /></div>
          <div className="flex gap-2 justify-end">
            <button type="button" onClick={() => setExpOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Add</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

function FilesForEvent({ eventId }) {
  const { data: { files = [] } = {} } = useQuery({
    queryKey: ['files', { event_id: eventId }],
    queryFn: () => api.get(`/files?event_id=${eventId}`).then((r) => r.data.files),
  });
  if (files.length === 0) return <p className="text-sm text-slate-500">No files uploaded for this event yet.</p>;
  return (
    <ul className="space-y-1">
      {files.map((f) => (
        <li key={f.id} className="flex items-center justify-between text-sm border-b py-1">
          <a href={`/api/files/${f.id}/download`} target="_blank" rel="noreferrer" className="flex items-center gap-2 text-brand-700 hover:underline">
            <FileText className="w-4 h-4"/> {f.original_name} <span className="text-xs text-slate-500">({Math.round(f.size_bytes/1024)} KB)</span>
          </a>
          <span className="text-xs text-slate-500 capitalize">{f.category.replace('_',' ')}</span>
        </li>
      ))}
    </ul>
  );
}
