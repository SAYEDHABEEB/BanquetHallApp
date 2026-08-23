// src/pages/Users.jsx — user management (owner only)
import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Edit2, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { api } from '../api/client.js';
import Modal from '../components/Modal.jsx';
import { RoleBadge } from '../components/Badges.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { fmtDateTime } from '../lib/format.js';

const empty = { email: '', password: '', full_name: '', phone: '', role: 'staff' };

export default function Users() {
  const { can, user: me } = useAuth();
  const qc = useQueryClient();
  const [show, setShow] = useState(false);
  const [edit, setEdit] = useState(null);
  const [form, setForm] = useState(empty);

  const { data: users = [] } = useQuery({ queryKey: ['users'], queryFn: () => api.get('/users').then((r) => r.data.users), enabled: can('user.read') });

  const save = useMutation({
    mutationFn: (b) => edit ? api.patch(`/users/${edit.id}`, b) : api.post('/auth/register', b),
    onSuccess: () => { toast.success('Saved'); qc.invalidateQueries({ queryKey: ['users'] }); setShow(false); setEdit(null); setForm(empty); },
    onError: (e) => toast.error(e.response?.data?.error || 'Failed'),
  });
  const del = useMutation({
    mutationFn: (id) => api.delete(`/users/${id}`),
    onSuccess: () => { toast.success('Deleted'); qc.invalidateQueries({ queryKey: ['users'] }); },
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Users</h1>
        {can('user.create') && <button onClick={() => { setForm(empty); setShow(true); }} className="btn-primary"><Plus className="w-4 h-4"/> New user</button>}
      </div>
      <div className="card overflow-x-auto">
        <table className="table-base">
          <thead><tr><th>Email</th><th>Name</th><th>Role</th><th>Phone</th><th>Last login</th><th></th></tr></thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td>{u.email}</td>
                <td>{u.full_name}</td>
                <td><RoleBadge role={u.role} /></td>
                <td className="text-xs">{u.phone || '—'}</td>
                <td className="text-xs">{u.last_login_at ? fmtDateTime(u.last_login_at) : 'never'}</td>
                <td>
                  <div className="flex gap-1">
                    {can('user.update') && <button onClick={() => { setEdit(u); setForm({ ...empty, ...u, password: '' }); setShow(true); }} className="btn-secondary btn-sm"><Edit2 className="w-3 h-3"/></button>}
                    {can('user.delete') && u.id !== me.id && <button onClick={() => { if (confirm('Delete?')) del.mutate(u.id); }} className="btn-danger btn-sm"><Trash2 className="w-3 h-3"/></button>}
                  </div>
                </td>
              </tr>
            ))}
            {users.length === 0 && <tr><td colSpan="6" className="text-center text-slate-500 py-6">No users.</td></tr>}
          </tbody>
        </table>
      </div>

      <Modal open={show} title={edit ? 'Edit user' : 'New user'} onClose={() => { setShow(false); setEdit(null); }}>
        <form onSubmit={(e) => { e.preventDefault(); const b = { ...form }; if (edit && !b.password) delete b.password; save.mutate(b); }} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div><label className="label">Email *</label><input className="input" type="email" value={form.email} onChange={(e) => setForm({...form, email: e.target.value})} required disabled={!!edit} /></div>
            <div><label className="label">{edit ? 'New password (leave blank to keep)' : 'Password *'}</label><input className="input" type="password" minLength={8} value={form.password} onChange={(e) => setForm({...form, password: e.target.value})} required={!edit} /></div>
            <div><label className="label">Full name *</label><input className="input" value={form.full_name} onChange={(e) => setForm({...form, full_name: e.target.value})} required /></div>
            <div><label className="label">Phone</label><input className="input" value={form.phone || ''} onChange={(e) => setForm({...form, phone: e.target.value})} /></div>
            <div className="col-span-2"><label className="label">Role *</label>
              <select className="input" value={form.role} onChange={(e) => setForm({...form, role: e.target.value})}>
                {['owner','manager','accountant','staff'].map((r) => <option key={r}>{r}</option>)}
              </select>
            </div>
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
