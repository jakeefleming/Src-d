import { useState } from 'react';
import Header from '../components/Header';
import './Dashboard.css';

function Dashboard() {
  const [thesis, setThesis] = useState('');

  return (
    <div className="dashboard">
      <Header />
      <main className="dashboard-main">
        <div className="dashboard-container">
          <div className="dashboard-hero">
            <h1 className="dashboard-hero-title">Investment Thesis</h1>
            <p className="dashboard-hero-subtitle">
              Define your investment criteria and let AI help you find perfect matches
            </p>
          </div>

          <div className="dashboard-content-grid">
            <div className="dashboard-card thesis-card">
              <div className="card-header">
                <h2 className="card-title">Your Thesis</h2>
                <p className="card-description">
                  Describe what you're looking for in your next investment
                </p>
              </div>
              <div className="card-body">
                <textarea
                  className="thesis-input"
                  placeholder="Example: Looking for B2B SaaS companies in the lower-middle market with $5M-$50M revenue, strong unit economics, and a defensible moat..."
                  rows="8"
                  value={thesis}
                  onChange={(e) => setThesis(e.target.value)}
                />
                <div className="card-actions">
                  <button className="btn btn-save">
                    <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-3m-1 4l-3 3m0 0l-3-3m3 3V4" />
                    </svg>
                    Save Thesis
                  </button>
                </div>
              </div>
            </div>

            <div className="dashboard-card ai-suggestions-card">
              <div className="card-header">
                <h2 className="card-title">AI Suggestions</h2>
                <p className="card-description">
                  Get intelligent recommendations based on your thesis
                </p>
              </div>
              <div className="card-body">
                <div className="ai-placeholder">
                  <div className="ai-icon-wrapper">
                    <svg className="w-16 h-16 mx-auto mb-6 text-blue-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
                    </svg>
                  </div>
                  <p className="text-gray-700 text-center font-semibold text-lg">
                    Create a thesis to get AI-powered suggestions
                  </p>
                  <p className="text-gray-500 text-center text-sm mt-2">
                    AI will analyze and provide recommendations
                  </p>
                </div>
              </div>
            </div>

            <div className="dashboard-card stats-card">
              <div className="card-header">
                <h2 className="card-title">Quick Stats</h2>
              </div>
              <div className="card-body">
                <div className="stats-grid">
                  <div className="stat-item">
                    <div className="stat-value">0</div>
                    <div className="stat-label">Active Deals</div>
                  </div>
                  <div className="stat-item">
                    <div className="stat-value">0</div>
                    <div className="stat-label">Companies Reviewed</div>
                  </div>
                  <div className="stat-item">
                    <div className="stat-value">0</div>
                    <div className="stat-label">Matches Found</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

export default Dashboard;
