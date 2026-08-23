// src/pages/Vendors.jsx
import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Phone, Mail } from 'lucide-react';
import toast from 'react-hot-toast';
import { api } from '../api/client.js';
import Modal from '../components/Modal.jsx';
import { useAuth } from '../context/AuthContext.jsx';

const empty = { name: '', category: 'catering', phone: '', email: '', address: '', gstin: '', notes: '' };

export default function Vendors() {
  const { can } = useAuth();
  const qc = useQueryClient();
  const [show, setShow] = useState(false);
  const [edit, setEdit] = useState(null);
  const [form, setForm] = useState(empty);

  const { data: vendors = [] } = useQuery({ queryKey: ['vendors'], queryFn: () => api.get('/vendors').then((r) => r.data.vendors) });
  const save = useMutation({
    mutationFn: (b) => edit ? api.patch(`/vendors/${edit.id}`, b) : api.post('/vendors', b),
    onSuccess: () => { toast.success('Saved'); qc.invalidateQueries({ queryKey: ['vendors'] }); setShow(false); setEdit(null); setForm(empty); },
    onError: (e) => toast.error(e.response?.data?.error || 'Failed'),
  });
  const del = useMutation({
    mutationFn: (id) => api.delete(`/vendors/${id}`),
    onSuccess: () => { toast.success('Deleted'); qc.invalidateQueries({ queryKey: ['vendors'] }); },
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Vendors</h1>
        {can('vendor.create') && <button onClick={() => { setForm(empty); setShow(true); }} className="btn-primary"><Plus className="w-4 h-4"/> New vendor</button>}
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {vendors.map((v) => (
          <div key={v.id} className="card p-4">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-bold">{v.name}</h3>
                <div className="text-xs text-slate-500 capitalize">{v.category} {v.gstin && `· GSTIN ${v.gstin}`}</div>
              </div>
              {can('vendor.update') && <button onClick={() => { setEdit(v); setForm({ ...empty, ...v }); setShow(true); }} className="btn-secondary btn-sm">Edit</button>}
            </div>
            <div className="text-xs mt-2 space-y-0.5">
              {v.phone && <div className="flex items-center gap-1"><Phone className="w-3 h-3"/> {v.phone}</div>}
              {v.email && <div className="flex items-center gap-1"><Mail className="w-3 h-3"/> {v.email}</div>}
              {v.address && <div className="text-slate-500">{v.address}</div>}
            </div>
            {can('vendor.delete') && <button onClick={() => { if (confirm('Delete?')) del.mutate(v.id); }} className="btn-danger btn-sm mt-2">Delete</button>}
          </div>
        ))}
        {vendors.length === 0 && <div className="text-slate-500">No vendors yet.</div>}
      </div>

      <Modal open={show} title={edit ? 'Edit vendor' : 'New vendor'} onClose={() => { setShow(false); setEdit(null); }}>
        <form onSubmit={(e) => { e.preventDefault(); save.mutate(form); }} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div><label className="label">Name *</label><input className="input" value={form.name} onChange={(e) => setForm({...form, name: e.target.value})} required /></div>
            <div><label className="label">Category *</label>
              <select className="input" value={form.category} onChange={(e) => setForm({...form, category: e.target.value})}>
                {['catering','decoration','music','photography','flowers','security','transport','other'].map((s) => <option key={s}>{s}</option>)}
              </select>
            </div>
            <div><label className="label">Phone</label><input className="input" value={form.phone || ''} onChange={(e) => setForm({...form, phone: e.target.value})} /></div>
            <div><label className="label">Email</label><input className="input" type="email" value={form.email || ''} onChange={(e) => setForm({...form, email: e.target.value})} /></div>
            <div><label className="label">GSTIN</label><input className="input" value={form.gstin || ''} onChange={(e) => setForm({...form, gstin: e.target.value})} /></div>
            <div className="col-span-2"><label className="label">Address</label><input className="input" value={form.address || ''} onChange={(e) => setForm({...form, address: e.target.value})} /></div>
            <div className="col-span-2"><label className="label">Notes</label><textarea className="input" rows="2" value={form.notes || ''} onChange={(e) => setForm({...form, notes: e.target.value})} /></div>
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
