// src/pages/Clients.jsx
import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Search } from 'lucide-react';
import toast from 'react-hot-toast';
import { api } from '../api/client.js';
import Modal from '../components/Modal.jsx';
import { useAuth } from '../context/AuthContext.jsx';

const empty = { name: '', phone: '', email: '', address: '', city: '', notes: '' };

export default function Clients() {
  const { can } = useAuth();
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [show, setShow] = useState(false);
  const [edit, setEdit] = useState(null);
  const [form, setForm] = useState(empty);

  const { data: clients = [] } = useQuery({
    queryKey: ['clients', search],
    queryFn: () => api.get(`/clients${search ? `?search=${encodeURIComponent(search)}` : ''}`).then((r) => r.data.clients),
  });

  const save = useMutation({
    mutationFn: (b) => edit ? api.patch(`/clients/${edit.id}`, b) : api.post('/clients', b),
    onSuccess: () => { toast.success('Saved'); qc.invalidateQueries({ queryKey: ['clients'] }); setShow(false); setEdit(null); setForm(empty); },
    onError: (e) => toast.error(e.response?.data?.error || 'Failed'),
  });
  const del = useMutation({
    mutationFn: (id) => api.delete(`/clients/${id}`),
    onSuccess: () => { toast.success('Deleted'); qc.invalidateQueries({ queryKey: ['clients'] }); },
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Clients</h1>
        {can('client.create') && <button onClick={() => { setForm(empty); setShow(true); }} className="btn-primary"><Plus className="w-4 h-4"/> New client</button>}
      </div>
      <div className="card p-3 flex items-center gap-2">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-2 top-2.5"/>
          <input className="input pl-8" placeholder="Search" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
      </div>
      <div className="card overflow-x-auto">
        <table className="table-base">
          <thead><tr><th>Name</th><th>Phone</th><th>Email</th><th>City</th><th>Notes</th><th></th></tr></thead>
          <tbody>
            {clients.map((c) => (
              <tr key={c.id}>
                <td className="font-medium">{c.name}</td>
                <td className="text-xs">{c.phone || '—'}</td>
                <td className="text-xs">{c.email || '—'}</td>
                <td className="text-xs">{c.city || '—'}</td>
                <td className="text-xs text-slate-500 truncate max-w-xs">{c.notes || '—'}</td>
                <td>
                  <div className="flex gap-1">
                    {can('client.update') && <button onClick={() => { setEdit(c); setForm({ ...empty, ...c }); setShow(true); }} className="btn-secondary btn-sm">Edit</button>}
                    {can('client.delete') && <button onClick={() => { if (confirm('Delete?')) del.mutate(c.id); }} className="btn-danger btn-sm">×</button>}
                  </div>
                </td>
              </tr>
            ))}
            {clients.length === 0 && <tr><td colSpan="6" className="text-center text-slate-500 py-6">No clients.</td></tr>}
          </tbody>
        </table>
      </div>

      <Modal open={show} title={edit ? 'Edit client' : 'New client'} onClose={() => { setShow(false); setEdit(null); }}>
        <form onSubmit={(e) => { e.preventDefault(); save.mutate(form); }} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div><label className="label">Name *</label><input className="input" value={form.name} onChange={(e) => setForm({...form, name: e.target.value})} required /></div>
            <div><label className="label">Phone</label><input className="input" value={form.phone || ''} onChange={(e) => setForm({...form, phone: e.target.value})} /></div>
            <div><label className="label">Email</label><input className="input" type="email" value={form.email || ''} onChange={(e) => setForm({...form, email: e.target.value})} /></div>
            <div><label className="label">City</label><input className="input" value={form.city || ''} onChange={(e) => setForm({...form, city: e.target.value})} /></div>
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
