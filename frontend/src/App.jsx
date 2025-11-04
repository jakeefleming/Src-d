import { BrowserRouter, Routes, Route } from 'react-router-dom';
import Dashboard from './routes/Dashboard';
import Uploads from './routes/Uploads';
import Upload from './routes/Upload';
import InvestorProfile from './routes/InvestorProfile';
import Targets from './routes/Targets';
import DealTracker from './routes/DealTracker';
import Login from './routes/Login';
import './App.css';
import Portfolio from './routes/Portfolio';
import AddAsset from './routes/AddAsset';
import EditAsset from './routes/EditAsset';

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/upload" element={<Upload />} />
        <Route path="/uploads" element={<Uploads />} />
        <Route path="/investor-profile" element={<InvestorProfile />} />
        <Route path="/targets" element={<Targets />} />
        <Route path="/login" element={<Login />} />
        <Route path="/deal-tracker" element={<DealTracker />} />
        <Route path="/portfolio" element={<Portfolio />} />
        <Route path="/portfolio/add" element={<AddAsset />} />
        <Route path="/portfolio/:id/edit" element={<EditAsset />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
