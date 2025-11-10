import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../stores/authStore';
import './Header.css';

function Header() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuthStore();
  
  const isActive = (path) => {
    return location.pathname === path;
  };

  const handleLogout = () => {
    logout();
    navigate('/landing');
  };

  return (
    <header className="header shadow-lg border-b-2 border-gradient-to-r from-blue-500 to-purple-500">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-20">
          <div className="flex items-center space-x-12">
            <Link to="/" className="text-3xl font-extrabold bg-gradient-to-r from-blue-600 via-purple-600 to-pink-600 bg-clip-text text-transparent hover:scale-105 transition-transform">
              Src'd
            </Link>
            <nav className="flex space-x-8">
              <Link
                to="/"
                className={`header-link text-sm font-semibold transition-colors ${
                  isActive('/') 
                    ? 'text-blue-600 header-link-active' 
                    : 'text-gray-700 hover:text-blue-600'
                }`}
              >
                Dashboard
              </Link>
              <Link
                to="/targets"
                className={`header-link text-sm font-semibold transition-colors ${
                  isActive('/targets') 
                    ? 'text-blue-600 header-link-active' 
                    : 'text-gray-700 hover:text-blue-600'
                }`}
              >
                Top Targets
              </Link>
              <Link
                to="/deal-tracker"
                className={`header-link text-sm font-semibold transition-colors ${
                  isActive('/deal-tracker') 
                    ? 'text-blue-600 header-link-active' 
                    : 'text-gray-700 hover:text-blue-600'
                }`}
              >
                Deal Tracker
              </Link>
              <Link
                to="/portfolio"
                className={`header-link text-sm font-semibold transition-colors ${
                  isActive('/portfolio') 
                    ? 'text-blue-600 header-link-active' 
                    : 'text-gray-700 hover:text-blue-600'
                }`}
              >
                Portfolio Overview
              </Link>
              <Link
                to="/uploads"
                className={`header-link text-sm font-semibold transition-colors ${
                  isActive('/uploads') 
                    ? 'text-blue-600 header-link-active' 
                    : 'text-gray-700 hover:text-blue-600'
                }`}
              >
                Uploads
              </Link>
              <Link
                to="/investor-profile"
                className={`header-link text-sm font-semibold transition-colors ${
                  isActive('/investor-profile') 
                    ? 'text-blue-600 header-link-active' 
                    : 'text-gray-700 hover:text-blue-600'
                }`}
              >
                Investor Profile
              </Link>
            </nav>
          </div>
          <div className="flex items-center space-x-4">
            {user && (
              <span className="text-sm text-gray-700 font-medium">
                {user.email}
              </span>
            )}
            <button
              onClick={handleLogout}
              className="ml-8 px-4 py-2 rounded-full font-bold bg-red-600 text-white hover:bg-red-700 transition-colors"
            >
              Logout
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}

export default Header;

