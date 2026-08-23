// src/pages/Files.jsx — file browser + uploader
import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Upload, FileText, Download, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { Link } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { fmtDateTime } from '../lib/format.js';

const CATEGORIES = [
  { v: 'booking_agreement', label: 'Booking agreement' },
  { v: 'id_proof',          label: 'Customer ID proof' },
  { v: 'payment_receipt',   label: 'Payment receipt' },
  { v: 'event_contract',    label: 'Event contract' },
  { v: 'quotation',         label: 'Quotation' },
  { v: 'invoice',           label: 'Invoice' },
  { v: 'other',             label: 'Other' },
];

export default function Files() {
  const { can } = useAuth();
  const qc = useQueryClient();
  const [cat, setCat] = useState('');
  const [eventId, setEventId] = useState('');
  const [leadId, setLeadId] = useState('');

  const { data: files = [] } = useQuery({
    queryKey: ['files', cat, eventId, leadId],
    queryFn: () => api.get(`/files${cat ? `?category=${cat}` : ''}${eventId ? `&event_id=${eventId}` : ''}${leadId ? `&lead_id=${leadId}` : ''}`).then((r) => r.data.files),
  });
  const { data: events = [] } = useQuery({ queryKey: ['events'], queryFn: () => api.get('/events').then((r) => r.data.events) });
  const { data: leads = [] }  = useQuery({ queryKey: ['leads'],  queryFn: () => api.get('/leads').then((r) => r.data.leads) });

  const upload = useMutation({
    mutationFn: ({ file, category, event_id, lead_id }) => {
      const fd = new FormData(); fd.append('file', file); fd.append('category', category);
      if (event_id) fd.append('event_id', event_id);
      if (lead_id) fd.append('lead_id', lead_id);
      return api.post('/files/upload', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
    },
    onSuccess: () => { toast.success('Uploaded'); qc.invalidateQueries({ queryKey: ['files'] }); },
    onError: (e) => toast.error(e.response?.data?.error || 'Failed'),
  });
  const del = useMutation({
    mutationFn: (id) => api.delete(`/files/${id}`),
    onSuccess: () => { toast.success('Deleted'); qc.invalidateQueries({ queryKey: ['files'] }); },
  });

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Documents</h1>

      {can('file.create') && (
        <div className="card p-4 space-y-3">
          <h3 className="font-semibold">Upload a document</h3>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
            <select id="fcat" className="input">
              {CATEGORIES.map((c) => <option key={c.v} value={c.v}>{c.label}</option>)}
            </select>
            <select id="fevent" className="input" value={eventId} onChange={(e) => setEventId(e.target.value)}>
              <option value="">— (not linked to event) —</option>
              {events.map((e) => <option key={e.id} value={e.id}>{e.event_number} · {e.event_type}</option>)}
            </select>
            <select id="flead" className="input" value={leadId} onChange={(e) => setLeadId(e.target.value)}>
              <option value="">— (not linked to lead) —</option>
              {leads.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            </select>
            <label className="btn-primary cursor-pointer justify-center">
              <Upload className="w-4 h-4"/> Choose file
              <input type="file" className="hidden" onChange={(e) => {
                if (!e.target.files[0]) return;
                upload.mutate({
                  file: e.target.files[0],
                  category: document.getElementById('fcat').value,
                  event_id: document.getElementById('fevent').value || null,
                  lead_id: document.getElementById('flead').value || null,
                });
                e.target.value = '';
              }}/>
            </label>
          </div>
          <p className="text-xs text-slate-500">PDF, images, Word, Excel — max 10 MB.</p>
        </div>
      )}

      <div className="card p-3">
        <select className="input max-w-xs" value={cat} onChange={(e) => setCat(e.target.value)}>
          <option value="">All categories</option>
          {CATEGORIES.map((c) => <option key={c.v} value={c.v}>{c.label}</option>)}
        </select>
      </div>

      <div className="card overflow-x-auto">
        <table className="table-base">
          <thead><tr><th>File</th><th>Category</th><th>Event / Lead</th><th>Size</th><th>Uploaded</th><th></th></tr></thead>
          <tbody>
            {files.map((f) => (
              <tr key={f.id}>
                <td className="flex items-center gap-1"><FileText className="w-4 h-4 text-slate-500"/> {f.original_name}</td>
                <td className="capitalize text-xs">{f.category.replace('_',' ')}</td>
                <td className="text-xs">
                  {f.event_id && <Link to={`/events/${f.event_id}`} className="text-brand-700 hover:underline">Event</Link>}
                  {f.lead_id && <Link to={`/leads/${f.lead_id}`} className="text-brand-700 hover:underline">Lead</Link>}
                  {!f.event_id && !f.lead_id && '—'}
                </td>
                <td className="text-xs">{Math.round(f.size_bytes / 1024)} KB</td>
                <td className="text-xs">{fmtDateTime(f.created_at)}</td>
                <td>
                  <div className="flex gap-1">
                    <a href={`/api/files/${f.id}/download`} target="_blank" rel="noreferrer" className="btn-secondary btn-sm"><Download className="w-3 h-3"/></a>
                    {can('file.delete') && <button onClick={() => { if (confirm('Delete?')) del.mutate(f.id); }} className="btn-danger btn-sm"><Trash2 className="w-3 h-3"/></button>}
                  </div>
                </td>
              </tr>
            ))}
            {files.length === 0 && <tr><td colSpan="6" className="text-center text-slate-500 py-6">No files.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
