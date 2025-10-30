import { Link, useLocation } from 'react-router-dom';
import './Header.css';

function Header() {
  const location = useLocation();
  
  const isActive = (path) => {
    return location.pathname === path;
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
        </div>
      </div>
    </header>
  );
}

export default Header;

