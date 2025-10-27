import { Link, useLocation } from 'react-router-dom';

function Header() {
  const location = useLocation();
  
  const isActive = (path) => {
    return location.pathname === path;
  };

  return (
    <header className="bg-white shadow-sm border-b border-gray-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-16">
          <div className="flex items-center">
            <Link to="/" className="text-2xl font-bold text-gray-900">
              Src'd
            </Link>
            <nav className="ml-8 flex space-x-6">
              <Link
                to="/"
                className={`text-sm font-medium transition-colors ${
                  isActive('/') 
                    ? 'text-blue-600 border-b-2 border-blue-600 pb-4' 
                    : 'text-gray-700 hover:text-gray-900'
                }`}
              >
                Dashboard
              </Link>
              <Link
                to="/upload"
                className={`text-sm font-medium transition-colors ${
                  isActive('/upload') 
                    ? 'text-blue-600 border-b-2 border-blue-600 pb-4' 
                    : 'text-gray-700 hover:text-gray-900'
                }`}
              >
                Upload
              </Link>
              <Link
                to="/investor-profile"
                className={`text-sm font-medium transition-colors ${
                  isActive('/investor-profile') 
                    ? 'text-blue-600 border-b-2 border-blue-600 pb-4' 
                    : 'text-gray-700 hover:text-gray-900'
                }`}
              >
                Investor Profile
              </Link>
            </nav>
            <div className="ml-8">
              <select className="text-sm border border-gray-300 rounded-md px-3 py-1 bg-white text-gray-700">
                <option>Select Organization</option>
                <option>Acme Capital</option>
                <option>Vertex Ventures</option>
              </select>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}

export default Header;

