// src/components/Layout.jsx — sidebar + topbar shell
import React, { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, Calendar, Users, Building2, FileText, Receipt,
  ShoppingBag, Truck, MessageSquare, BarChart3, Shield, LogOut, Menu, X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { RoleBadge } from './Badges.jsx';

const NAV = [
  { to: '/',              label: 'Dashboard',  perm: 'analytics.read',     icon: LayoutDashboard },
  { to: '/calendar',      label: 'Calendar',   perm: 'event.read',         icon: Calendar },
  { to: '/leads',         label: 'Leads',      perm: 'lead.read',          icon: Users },
  { to: '/events',        label: 'Events',     perm: 'event.read',         icon: Calendar },
  { to: '/quotations',    label: 'Quotations', perm: 'quotation.read',     icon: FileText },
  { to: '/payments',      label: 'Payments',   perm: 'payment.read',       icon: Receipt },
  { to: '/expenses',      label: 'Expenses',   perm: 'expense.read',       icon: ShoppingBag },
  { to: '/vendors',       label: 'Vendors',    perm: 'vendor.read',        icon: Truck },
  { to: '/clients',       label: 'Clients',    perm: 'client.read',        icon: Users },
  { to: '/halls',         label: 'Halls',      perm: 'hall.read',          icon: Building2 },
  { to: '/notifications', label: 'Messages',   perm: 'notification.read',  icon: MessageSquare },
  { to: '/files',         label: 'Documents',  perm: 'file.read',          icon: FileText },
  { to: '/analytics',     label: 'Analytics',  perm: 'analytics.read',     icon: BarChart3 },
  { to: '/audit',         label: 'Audit log',  perm: 'audit.read',         icon: Shield },
];

export default function Layout({ children }) {
  const { user, logout, can } = useAuth();
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();

  const role = user?.role || 'staff';
  const items = NAV.filter((n) => !n.perm || can(role, n.perm));

  return (
    <div className="min-h-screen flex bg-slate-50">
      {/* Mobile overlay */}
      {open && <div className="fixed inset-0 bg-slate-900/40 z-30 md:hidden" onClick={() => setOpen(false)} />}

      {/* Sidebar */}
      <aside className={`fixed md:static inset-y-0 left-0 w-60 bg-slate-900 text-slate-100 z-40 transform ${open ? 'translate-x-0' : '-translate-x-full'} md:translate-x-0 transition-transform`}>
        <div className="p-4 border-b border-slate-800 flex items-center justify-between">
          <div>
            <div className="font-bold text-lg">Banquet Hall</div>
            <div className="text-xs text-slate-400">{user?.org_name}</div>
          </div>
          <button className="md:hidden p-1" onClick={() => setOpen(false)}>
            <X className="w-4 h-4" />
          </button>
        </div>
        <nav className="p-2 space-y-0.5 overflow-y-auto" style={{ maxHeight: 'calc(100vh - 130px)' }}>
          {items.map((n) => {
            const Icon = n.icon;
            return (
              <NavLink
                key={n.to}
                to={n.to}
                end={n.to === '/'}
                onClick={() => setOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-2 px-3 py-2 rounded text-sm ${isActive ? 'bg-brand-600 text-white' : 'text-slate-300 hover:bg-slate-800'}`
                }
              >
                <Icon className="w-4 h-4" />
                {n.label}
              </NavLink>
            );
          })}
        </nav>
      </aside>

      {/* Main */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between sticky top-0 z-20">
          <div className="flex items-center gap-2">
            <button className="md:hidden p-1" onClick={() => setOpen(true)}>
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm text-slate-500">Logged in as <span className="font-medium text-slate-800">{user?.full_name}</span> · <RoleBadge role={user?.role} /></div>
          </div>
          <button onClick={() => { logout(); }} className="btn-secondary btn-sm">
            <LogOut className="w-4 h-4" /> Logout
          </button>
        </header>
        <main className="p-4 md:p-6 flex-1 overflow-x-auto">{children}</main>
      </div>
    </div>
  );
}
