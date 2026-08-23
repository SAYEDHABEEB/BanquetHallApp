// src/components/Badges.jsx — small status pills used across pages
import React from 'react';

const COLOR = {
  // Lead status
  new:        'bg-slate-100 text-slate-700',
  contacted:  'bg-blue-100 text-blue-700',
  qualified:  'bg-amber-100 text-amber-700',
  quoted:     'bg-purple-100 text-purple-700',
  won:        'bg-green-100 text-green-700',
  lost:       'bg-red-100 text-red-700',
  // Event status
  inquiry:    'bg-slate-100 text-slate-700',
  confirmed:  'bg-green-100 text-green-700',
  cancelled:  'bg-red-100 text-red-700',
  completed:  'bg-blue-100 text-blue-700',
  // Quotation status
  draft:      'bg-slate-100 text-slate-700',
  sent:       'bg-blue-100 text-blue-700',
  accepted:   'bg-green-100 text-green-700',
  rejected:   'bg-red-100 text-red-700',
  expired:    'bg-amber-100 text-amber-700',
  // Notification status
  queued:     'bg-slate-100 text-slate-700',
  delivered:  'bg-blue-100 text-blue-700',
  failed:     'bg-red-100 text-red-700',
  read:       'bg-green-100 text-green-700',
};

export function StatusBadge({ value }) {
  const cls = COLOR[value] || 'bg-slate-100 text-slate-700';
  return <span className={`badge ${cls}`}>{value}</span>;
}

export function RoleBadge({ role }) {
  const cls = {
    owner:      'bg-purple-100 text-purple-700',
    manager:    'bg-blue-100 text-blue-700',
    accountant: 'bg-amber-100 text-amber-700',
    staff:      'bg-slate-100 text-slate-700',
  }[role] || 'bg-slate-100';
  return <span className={`badge ${cls}`}>{role}</span>;
}

export function Money({ value, currency = 'INR' }) {
  const symbol = currency === 'INR' ? '₹' : currency;
  const n = Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
  return <span>{symbol}{n}</span>;
}
