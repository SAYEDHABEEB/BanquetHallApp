// src/pages/QuotationDetail.jsx
import React from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Send, CheckCircle, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { api } from '../api/client.js';
import { StatusBadge, Money } from '../components/Badges.jsx';
import { useAuth } from '../context/AuthContext.jsx';

export default function QuotationDetail() {
  const { id } = useParams();
  const { can } = useAuth();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { data, isLoading } = useQuery({ queryKey: ['quotation', id], queryFn: () => api.get(`/quotations/${id}`).then((r) => r.data) });
  const send = useMutation({ mutationFn: () => api.post(`/quotations/${id}/send`), onSuccess: () => { toast.success('Sent'); qc.invalidateQueries({ queryKey: ['quotation', id] }); } });
  const setStatus = useMutation({
    mutationFn: (status) => api.patch(`/quotations/${id}`, { status }),
    onSuccess: () => { toast.success('Updated'); qc.invalidateQueries({ queryKey: ['quotation', id] }); qc.invalidateQueries({ queryKey: ['quotations'] }); },
  });
  const convertToEvent = useMutation({
    mutationFn: () => api.post('/events', { hall_id: data.quotation.hall_id, client_id: data.quotation.client_id, lead_id: data.quotation.lead_id, quotation_id: id, event_type: data.quotation.event_type, event_date: data.quotation.event_date, start_time: '18:00', end_time: '23:00', guest_count: data.quotation.guest_count, total_amount: data.quotation.grand_total, status: 'confirmed' }),
    onSuccess: (r) => { toast.success('Event created'); navigate(`/events/${r.data.event.id}`); },
    onError: (e) => toast.error(e.response?.data?.error || 'Failed'),
  });

  if (isLoading) return <div className="text-slate-500">Loading…</div>;
  if (!data) return <div className="text-slate-500">Not found.</div>;
  const { quotation: q, items = [] } = data;

  return (
    <div className="space-y-4">
      <Link to="/quotations" className="text-sm text-slate-500 inline-flex items-center gap-1"><ArrowLeft className="w-4 h-4"/> Back</Link>
      <div className="card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">{q.quote_number}</h1>
            <div className="text-sm text-slate-500 mt-1">{q.lead_name || q.client_name || '—'} · {q.event_type} {q.event_date && `· ${q.event_date}`}</div>
          </div>
          <div className="flex items-center gap-2">
            <StatusBadge value={q.status} />
            {can('quotation.update') && q.status === 'draft' && <button onClick={() => send.mutate()} className="btn-primary btn-sm"><Send className="w-3 h-3"/> Send</button>}
            {can('quotation.update') && q.status === 'sent' && <button onClick={() => setStatus.mutate('accepted')} className="btn-primary btn-sm"><CheckCircle className="w-3 h-3"/> Accept</button>}
            {can('quotation.update') && q.status === 'sent' && <button onClick={() => setStatus.mutate('rejected')} className="btn-secondary btn-sm"><X className="w-3 h-3"/> Reject</button>}
            {can('event.create') && q.status === 'accepted' && <button onClick={() => convertToEvent.mutate()} className="btn-primary btn-sm">Convert to event</button>}
          </div>
        </div>
      </div>

      <div className="card p-4">
        <table className="table-base">
          <thead>
            <tr><th>Description</th><th>Qty</th><th>Unit</th><th>Tax</th><th className="text-right">Line total</th></tr>
          </thead>
          <tbody>
            {items.map((it) => (
              <tr key={it.id}>
                <td>{it.description}</td>
                <td>{it.qty}</td>
                <td><Money value={it.unit_price} /></td>
                <td>{(Number(it.tax_rate) * 100).toFixed(1)}%</td>
                <td className="text-right"><Money value={it.line_total} /></td>
              </tr>
            ))}
            {items.length === 0 && <tr><td colSpan="5" className="text-center text-slate-500 py-4">No items.</td></tr>}
          </tbody>
        </table>
        <div className="mt-3 text-right text-sm space-y-1">
          <div>Subtotal: <Money value={q.subtotal} /></div>
          <div>Tax: <Money value={q.tax_total} /></div>
          <div className="text-lg font-bold">Grand total: <Money value={q.grand_total} /></div>
        </div>
      </div>

      {q.notes && <div className="card p-4"><div className="label">Notes</div><div className="whitespace-pre-wrap text-sm">{q.notes}</div></div>}
      {q.terms && <div className="card p-4"><div className="label">Terms</div><div className="whitespace-pre-wrap text-sm">{q.terms}</div></div>}
    </div>
  );
}
