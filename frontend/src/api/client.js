// src/api/client.js — axios with JWT auth, base URL from VITE_API_URL or relative
import axios from 'axios';

const baseURL = (import.meta.env.VITE_API_URL || '') + '/api';

export const api = axios.create({ baseURL });

api.interceptors.request.use((cfg) => {
  const token = localStorage.getItem('banquet_token');
  if (token) cfg.headers.Authorization = `Bearer ${token}`;
  return cfg;
});

api.interceptors.response.use(
  (r) => r,
  (err) => {
    if (err.response?.status === 401) {
      // Token expired or invalid
      if (location.pathname !== '/login') {
        localStorage.removeItem('banquet_token');
        location.href = '/login';
      }
    }
    return Promise.reject(err);
  }
);
