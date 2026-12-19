import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { CasherLogin } from "./pages/casher/CasherLogin";
import { CasherPos } from "./pages/casher/CasherPos";

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<CasherLogin />} />
        <Route path="/pos" element={<CasherPos />} />
        <Route path="/" element={<Navigate to="/login" replace />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
