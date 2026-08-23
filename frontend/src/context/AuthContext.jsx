// src/context/AuthContext.jsx — auth state + permission checks
import React, { createContext, useContext, useEffect, useState } from 'react';
import { api } from '../api/client.js';

const AuthCtx = createContext(null);

const PERMISSIONS = {
  owner: [
    'org.*', 'user.*', 'hall.*', 'client.*', 'event.*', 'lead.*', 'quotation.*',
    'expense.*', 'vendor.*', 'payment.*', 'file.*', 'analytics.*', 'notification.*', 'audit.*',
  ],
  manager: [
    'hall.*', 'client.*', 'event.*', 'lead.*', 'quotation.*', 'expense.read', 'expense.create',
    'vendor.*', 'payment.create', 'payment.read', 'file.*', 'notification.*', 'analytics.read',
  ],
  accountant: [
    'event.read', 'expense.*', 'payment.*', 'vendor.read', 'analytics.read', 'audit.read', 'file.*', 'client.read',
  ],
  staff: [
    'hall.read', 'event.read', 'event.update', 'lead.read', 'lead.update',
    'client.read', 'file.read', 'file.create',
  ],
};

export function can(role, perm) {
  if (!perm) return true; // no perm specified = allowed
  const perms = PERMISSIONS[role] || [];
  if (perms.includes('*')) return true;
  if (perms.includes(perm)) return true;
  const dot = String(perm).indexOf('.');
  if (dot > 0) {
    const ns = perm.slice(0, dot);
    if (perms.includes(`${ns}.*`)) return true;
  }
  return false;
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  async function loadMe() {
    try {
      const r = await api.get('/auth/me');
      setUser(r.data.user);
    } catch {
      setUser(null);
      localStorage.removeItem('banquet_token');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const t = localStorage.getItem('banquet_token');
    if (t) loadMe(); else setLoading(false);
  }, []);

  async function login(email, password) {
    const r = await api.post('/auth/login', { email, password });
    localStorage.setItem('banquet_token', r.data.token);
    setUser(r.data.user);
    return r.data.user;
  }

  function logout() {
    localStorage.removeItem('banquet_token');
    setUser(null);
    location.href = '/login';
  }

  return (
    <AuthCtx.Provider value={{ user, loading, login, logout, loadMe, can }}>
      {children}
    </AuthCtx.Provider>
  );
}

export function useAuth() {
  return useContext(AuthCtx);
}
