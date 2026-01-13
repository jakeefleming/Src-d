import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import ProtectedRoute from './components/ProtectedRoute';
import Landing from './routes/Landing';
import Signup from './routes/Signup';
import Login from './routes/Login';
import Dashboard from './routes/Dashboard';
import Uploads from './routes/Uploads';
import Upload from './routes/Upload';
import InvestorProfile from './routes/InvestorProfile';
import Targets from './routes/Targets';
import DealTracker from './routes/DealTracker';
import Portfolio from './routes/Portfolio';
import AddAsset from './routes/AddAsset';
import EditAsset from './routes/EditAsset';
import CompanyProfile from './routes/CompanyProfile';
import UploadResults from './routes/UploadResults';
import ForgotPassword from './routes/ForgotPassword';
import ResetPassword from './routes/ResetPassword';

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/landing" element={<Landing />} />
        <Route path="/signup" element={<Signup />} />
        <Route path="/login" element={<Login />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route
          path="/"
          element={
            <ProtectedRoute>
              <Dashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/upload"
          element={
            <ProtectedRoute>
              <Upload />
            </ProtectedRoute>
          }
        />
        <Route
          path="/uploads"
          element={
            <ProtectedRoute>
              <Uploads />
            </ProtectedRoute>
          }
        />
        <Route
          path="/uploads/:id/results"
          element={
            <ProtectedRoute>
              <UploadResults />
            </ProtectedRoute>
          }
        />
        <Route
          path="/investor-profile"
          element={
            <ProtectedRoute>
              <InvestorProfile />
            </ProtectedRoute>
          }
        />
        <Route
          path="/targets"
          element={
            <ProtectedRoute>
              <Targets />
            </ProtectedRoute>
          }
        />
        <Route
          path="/deal-tracker"
          element={
            <ProtectedRoute>
              <DealTracker />
            </ProtectedRoute>
          }
        />
        <Route
          path="/company/:id"
          element={
            <ProtectedRoute>
              <CompanyProfile />
            </ProtectedRoute>
          }
        />
        <Route
          path="/portfolio"
          element={
            <ProtectedRoute>
              <Portfolio />
            </ProtectedRoute>
          }
        />
        <Route
          path="/portfolio/add"
          element={
            <ProtectedRoute>
              <AddAsset />
            </ProtectedRoute>
          }
        />
        <Route
          path="/portfolio/:id/edit"
          element={
            <ProtectedRoute>
              <EditAsset />
            </ProtectedRoute>
          }
        />
        <Route path="*" element={<Navigate to="/landing" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
