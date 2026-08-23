// src/lib/format.js — date and currency helpers
import { format, parseISO } from 'date-fns';

export function fmtDate(d) {
  if (!d) return '—';
  try {
    const date = typeof d === 'string' ? parseISO(d) : d;
    return format(date, 'dd MMM yyyy');
  } catch { return String(d); }
}

export function fmtDateTime(d) {
  if (!d) return '—';
  try {
    const date = typeof d === 'string' ? parseISO(d) : d;
    return format(date, 'dd MMM yyyy, HH:mm');
  } catch { return String(d); }
}

export function fmtTime(t) {
  if (!t) return '—';
  return String(t).slice(0, 5);
}
