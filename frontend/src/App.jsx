// src/App.jsx — routes
import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './context/AuthContext.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import Layout from './components/Layout.jsx';

import Login from './pages/Login.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Calendar from './pages/Calendar.jsx';
import Events from './pages/Events.jsx';
import EventDetail from './pages/EventDetail.jsx';
import Leads from './pages/Leads.jsx';
import LeadDetail from './pages/LeadDetail.jsx';
import Quotations from './pages/Quotations.jsx';
import QuotationDetail from './pages/QuotationDetail.jsx';
import Clients from './pages/Clients.jsx';
import Halls from './pages/Halls.jsx';
import Vendors from './pages/Vendors.jsx';
import Payments from './pages/Payments.jsx';
import Expenses from './pages/Expenses.jsx';
import Notifications from './pages/Notifications.jsx';
import Files from './pages/Files.jsx';
import Analytics from './pages/Analytics.jsx';
import Audit from './pages/Audit.jsx';
import Users from './pages/Users.jsx';

export default function App() {
  const { user } = useAuth();

  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to="/" replace /> : <Login />} />
      <Route
        path="/*"
        element={
          <ProtectedRoute>
            <Layout>
              <Routes>
                <Route index element={<ProtectedRoute perm="analytics.read"><Dashboard /></ProtectedRoute>} />
                <Route path="calendar" element={<ProtectedRoute perm="event.read"><Calendar /></ProtectedRoute>} />
                <Route path="events" element={<ProtectedRoute perm="event.read"><Events /></ProtectedRoute>} />
                <Route path="events/:id" element={<ProtectedRoute perm="event.read"><EventDetail /></ProtectedRoute>} />
                <Route path="leads" element={<ProtectedRoute perm="lead.read"><Leads /></ProtectedRoute>} />
                <Route path="leads/:id" element={<ProtectedRoute perm="lead.read"><LeadDetail /></ProtectedRoute>} />
                <Route path="quotations" element={<ProtectedRoute perm="quotation.read"><Quotations /></ProtectedRoute>} />
                <Route path="quotations/:id" element={<ProtectedRoute perm="quotation.read"><QuotationDetail /></ProtectedRoute>} />
                <Route path="clients" element={<ProtectedRoute perm="client.read"><Clients /></ProtectedRoute>} />
                <Route path="halls" element={<ProtectedRoute perm="hall.read"><Halls /></ProtectedRoute>} />
                <Route path="vendors" element={<ProtectedRoute perm="vendor.read"><Vendors /></ProtectedRoute>} />
                <Route path="payments" element={<ProtectedRoute perm="payment.read"><Payments /></ProtectedRoute>} />
                <Route path="expenses" element={<ProtectedRoute perm="expense.read"><Expenses /></ProtectedRoute>} />
                <Route path="notifications" element={<ProtectedRoute perm="notification.read"><Notifications /></ProtectedRoute>} />
                <Route path="files" element={<ProtectedRoute perm="file.read"><Files /></ProtectedRoute>} />
                <Route path="analytics" element={<ProtectedRoute perm="analytics.read"><Analytics /></ProtectedRoute>} />
                <Route path="audit" element={<ProtectedRoute perm="audit.read"><Audit /></ProtectedRoute>} />
                <Route path="users" element={<ProtectedRoute perm="user.read"><Users /></ProtectedRoute>} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Layout>
          </ProtectedRoute>
        }
      />
    </Routes>
  );
}
