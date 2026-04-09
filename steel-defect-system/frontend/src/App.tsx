import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { DetectionResultProvider } from "./contexts/DetectionResultContext";
import { AuthProvider } from "./contexts/AuthContext";
import Layout from "./components/Layout";
import Dashboard from "./pages/Dashboard";
import ImageDetection from "./pages/ImageDetection";
import History from "./pages/History";
import RecordBook from "./pages/RecordBook";
import BatchManagement from "./pages/BatchManagement";
import RequireAuth from "./components/RequireAuth";
import AuthPage from "./pages/AuthPage";

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <DetectionResultProvider>
          <Routes>
            <Route path="/auth/login" element={<AuthPage />} />
            <Route path="/auth" element={<AuthPage />} />
            <Route path="/" element={<Layout />}>
              <Route element={<RequireAuth />}>
                <Route index element={<Navigate to="/dashboard" replace />} />
                <Route path="dashboard" element={<Dashboard />} />
                <Route path="detect" element={<ImageDetection />} />
                <Route path="history" element={<History />} />
                <Route path="recordbook" element={<RecordBook />} />
                <Route path="batches" element={<BatchManagement />} />
              </Route>
            </Route>
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </DetectionResultProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
