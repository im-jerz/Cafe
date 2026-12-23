import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AdminLogin } from "./pages/admin/AdminLogin";
import { AdminDashboard } from "./pages/admin/AdminDashboard";
import { MenuManagement } from "./pages/admin/MenuManagement";
import { SalesMonitoring } from "./pages/admin/SalesMonitoring";
import { InventoryManagement } from "./pages/admin/InventoryManagement";

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<AdminLogin />} />
        <Route path="/dashboard" element={<AdminDashboard />} />
        <Route path="/menu" element={<MenuManagement />} />
        <Route path="/sales" element={<SalesMonitoring />} />
        <Route path="/inventory" element={<InventoryManagement />} />
        <Route path="/" element={<Navigate to="/login" replace />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
