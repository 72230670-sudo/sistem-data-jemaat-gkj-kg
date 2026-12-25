import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import LandingPage from './components/landing/LandingPage';
import Login from './pages/Auth/Login';
import DashboardAdminWilayah from './pages/adminWilayah/DashboardAdminWilayah';
import DashboardJemaat from './pages/jemaat/DashboardJemaat';

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<Login />} />
        <Route path="/admin-wilayah" element={<DashboardAdminWilayah />} />
        <Route path="/DashboardJemaat" element={<DashboardJemaat />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
