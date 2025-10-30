import { BrowserRouter, Routes, Route } from 'react-router-dom';
import Dashboard from './routes/Dashboard';
import Uploads from './routes/Uploads';
import Upload from './routes/Upload';
import InvestorProfile from './routes/InvestorProfile';
import Targets from './routes/Targets';
import Login from './routes/Login';
import './App.css';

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
      </Routes>
    </BrowserRouter>
  );
}

export default App;
