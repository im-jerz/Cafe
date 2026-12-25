import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AdminLogin } from "./pages/admin/AdminLogin";
import { AdminDashboard } from "./pages/admin/AdminDashboard";
import { MenuManagement } from "./pages/admin/MenuManagement";
import { SalesMonitoring } from "./pages/admin/SalesMonitoring";
import { InventoryManagement } from "./pages/admin/InventoryManagement";
import { RiderApplications } from "./pages/admin/RiderApplications";
import { CasherAccounts } from "./pages/admin/CasherAccounts";
import { Complaints } from "./pages/admin/Complaints";
import { DeliveryMonitoring } from "./pages/admin/DeliveryMonitoring";

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<AdminLogin />} />
        <Route path="/dashboard" element={<AdminDashboard />} />
        <Route path="/menu" element={<MenuManagement />} />
        <Route path="/sales" element={<SalesMonitoring />} />
        <Route path="/deliveries" element={<DeliveryMonitoring />} />
        <Route path="/inventory" element={<InventoryManagement />} />
        <Route path="/complaints" element={<Complaints />} />
        <Route path="/rider-applications" element={<RiderApplications />} />
        <Route path="/casher-accounts" element={<CasherAccounts />} />
        <Route path="/" element={<Navigate to="/login" replace />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
