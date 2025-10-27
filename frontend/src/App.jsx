import { BrowserRouter, Routes, Route } from 'react-router-dom';
import Dashboard from './routes/Dashboard';
import Upload from './routes/Upload';
import InvestorProfile from './routes/InvestorProfile';
import './App.css';

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/upload" element={<Upload />} />
        <Route path="/investor-profile" element={<InvestorProfile />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
