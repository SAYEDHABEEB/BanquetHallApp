// src/pages/LeadDetail.jsx
import React from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, MessageSquare, FileText, CheckCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import { api } from '../api/client.js';
import { StatusBadge, Money } from '../components/Badges.jsx';
import { fmtDate, fmtDateTime } from '../lib/format.js';
import { useAuth } from '../context/AuthContext.jsx';

export default function LeadDetail() {
  const { id } = useParams();
  const { can } = useAuth();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { data: lead, isLoading } = useQuery({
    queryKey: ['lead', id],
    queryFn: () => api.get(`/leads/${id}`).then((r) => r.data.lead),
  });
  const update = useMutation({
    mutationFn: (b) => api.patch(`/leads/${id}`, b),
    onSuccess: () => { toast.success('Updated'); qc.invalidateQueries({ queryKey: ['lead', id] }); qc.invalidateQueries({ queryKey: ['leads'] }); },
  });
  const sendNotif = useMutation({
    mutationFn: () => api.post('/notifications/send', { template: 'lead_followup', recipient: lead.phone, vars: { leadName: lead.name } }),
    onSuccess: () => toast.success('Follow-up message queued'),
    onError: (e) => toast.error(e.response?.data?.error || 'No phone number on file'),
  });

  if (isLoading) return <div className="text-slate-500">Loading…</div>;
  if (!lead) return <div className="text-slate-500">Not found.</div>;

  return (
    <div className="space-y-4">
      <Link to="/leads" className="text-sm text-slate-500 inline-flex items-center gap-1"><ArrowLeft className="w-4 h-4"/> Back to leads</Link>
      <div className="card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">{lead.name}</h1>
            <div className="text-sm text-slate-500 mt-1 space-x-3">
              {lead.phone && <span>📞 {lead.phone}</span>}
              {lead.email && <span>✉ {lead.email}</span>}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <StatusBadge value={lead.status} />
            {can('notification.create') && lead.phone && (
              <button onClick={() => sendNotif.mutate()} className="btn-secondary btn-sm"><MessageSquare className="w-3 h-3"/> Send follow-up</button>
            )}
            <Link to="/quotations" className="btn-primary btn-sm"><FileText className="w-3 h-3"/> Make quotation</Link>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-5 text-sm">
          <div><div className="label">Source</div><div className="capitalize">{lead.source || '—'}</div></div>
          <div><div className="label">Event type</div><div className="capitalize">{lead.event_type || '—'}</div></div>
          <div><div className="label">Event date</div><div>{lead.event_date ? fmtDate(lead.event_date) : '—'}</div></div>
          <div><div className="label">Guests</div><div>{lead.guest_count || '—'}</div></div>
          <div><div className="label">Budget</div><div>{lead.budget_inr ? <Money value={lead.budget_inr} /> : '—'}</div></div>
          <div><div className="label">Hall</div><div>{lead.hall_name || '—'}</div></div>
          <div><div className="label">Follow-up</div><div>{lead.follow_up_at ? fmtDateTime(lead.follow_up_at) : '—'}</div></div>
          <div><div className="label">Assigned to</div><div>{lead.assigned_to_name || '—'}</div></div>
        </div>

        {lead.notes && <div className="mt-4 p-3 bg-slate-50 rounded text-sm whitespace-pre-wrap">{lead.notes}</div>}

        <div className="mt-5 flex flex-wrap gap-2">
          {['new','contacted','qualified','quoted','won','lost'].map((s) => (
            <button key={s}
              disabled={!can('lead.update') || lead.status === s}
              onClick={() => update.mutate({ status: s })}
              className={`btn-sm rounded ${lead.status === s ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}>
              {s}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
