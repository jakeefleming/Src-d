import { Link } from 'react-router-dom';

function Header() {
  return (
    <header className="bg-white shadow-sm border-b border-gray-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-16">
          <div className="flex items-center">
            <Link to="/" className="text-2xl font-bold text-gray-900">
              Src'd
            </Link>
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

