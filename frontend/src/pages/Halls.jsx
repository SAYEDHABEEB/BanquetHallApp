// src/pages/Halls.jsx
import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import toast from 'react-hot-toast';
import { api } from '../api/client.js';
import Modal from '../components/Modal.jsx';
import { Money } from '../components/Badges.jsx';
import { useAuth } from '../context/AuthContext.jsx';

const empty = { name: '', capacity: 100, hourly_rate: 0, description: '', amenities: [], color: '#3b82f6', is_active: true };

export default function Halls() {
  const { can } = useAuth();
  const qc = useQueryClient();
  const [show, setShow] = useState(false);
  const [edit, setEdit] = useState(null);
  const [form, setForm] = useState(empty);

  const { data: halls = [] } = useQuery({ queryKey: ['halls'], queryFn: () => api.get('/halls').then((r) => r.data.halls) });
  const save = useMutation({
    mutationFn: (b) => edit ? api.patch(`/halls/${edit.id}`, b) : api.post('/halls', b),
    onSuccess: () => { toast.success('Saved'); qc.invalidateQueries({ queryKey: ['halls'] }); setShow(false); setEdit(null); setForm(empty); },
    onError: (e) => toast.error(e.response?.data?.error || 'Failed'),
  });
  const del = useMutation({
    mutationFn: (id) => api.delete(`/halls/${id}`),
    onSuccess: () => { toast.success('Deleted'); qc.invalidateQueries({ queryKey: ['halls'] }); },
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Halls</h1>
        {can('hall.create') && <button onClick={() => { setForm(empty); setShow(true); }} className="btn-primary"><Plus className="w-4 h-4"/> New hall</button>}
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {halls.map((h) => (
          <div key={h.id} className="card p-4">
            <div className="flex items-start justify-between">
              <div>
                <div className="flex items-center gap-2"><div className="w-3 h-3 rounded" style={{ background: h.color }}/><h3 className="font-bold">{h.name}</h3></div>
                <div className="text-xs text-slate-500 mt-1">{h.description || '—'}</div>
              </div>
              {can('hall.update') && <button onClick={() => { setEdit(h); setForm({ ...empty, ...h, amenities: h.amenities || [] }); setShow(true); }} className="btn-secondary btn-sm">Edit</button>}
            </div>
            <div className="grid grid-cols-2 gap-3 mt-3 text-sm">
              <div><div className="label">Capacity</div><div>{h.capacity}</div></div>
              <div><div className="label">Hourly rate</div><div><Money value={h.hourly_rate} /></div></div>
            </div>
            {h.amenities && h.amenities.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1">
                {h.amenities.map((a, i) => <span key={i} className="badge bg-slate-100 text-slate-700">{a}</span>)}
              </div>
            )}
            {can('hall.delete') && <button onClick={() => { if (confirm('Delete?')) del.mutate(h.id); }} className="btn-danger btn-sm mt-3">Delete</button>}
          </div>
        ))}
        {halls.length === 0 && <div className="text-slate-500">No halls yet.</div>}
      </div>

      <Modal open={show} title={edit ? 'Edit hall' : 'New hall'} onClose={() => { setShow(false); setEdit(null); }}>
        <form onSubmit={(e) => { e.preventDefault(); save.mutate({ ...form, capacity: Number(form.capacity), hourly_rate: Number(form.hourly_rate), amenities: typeof form.amenities === 'string' ? form.amenities.split(',').map(s => s.trim()).filter(Boolean) : form.amenities }); }} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div><label className="label">Name *</label><input className="input" value={form.name} onChange={(e) => setForm({...form, name: e.target.value})} required /></div>
            <div><label className="label">Color</label><input className="input h-10" type="color" value={form.color} onChange={(e) => setForm({...form, color: e.target.value})} /></div>
            <div><label className="label">Capacity *</label><input className="input" type="number" min="1" value={form.capacity} onChange={(e) => setForm({...form, capacity: e.target.value})} required /></div>
            <div><label className="label">Hourly rate (₹)</label><input className="input" type="number" min="0" value={form.hourly_rate} onChange={(e) => setForm({...form, hourly_rate: e.target.value})} /></div>
            <div className="col-span-2"><label className="label">Description</label><textarea className="input" rows="2" value={form.description || ''} onChange={(e) => setForm({...form, description: e.target.value})} /></div>
            <div className="col-span-2"><label className="label">Amenities (comma-separated)</label><input className="input" value={(form.amenities || []).join(', ')} onChange={(e) => setForm({...form, amenities: e.target.value})} /></div>
          </div>
          <div className="flex gap-2 justify-end">
            <button type="button" onClick={() => { setShow(false); setEdit(null); }} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Save</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
