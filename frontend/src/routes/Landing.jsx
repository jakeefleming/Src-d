import { useState } from 'react';
import { Link } from 'react-router-dom';
import Button from '../components/Button';
import { apiGetGoogleSignInUrl, apiGetMicrosoftSignInUrl } from '../lib/auth.js';
import './Landing.css';

function Landing() {
  const [googleLoading, setGoogleLoading] = useState(false);
  const [microsoftLoading, setMicrosoftLoading] = useState(false);

  const handleGoogleSignIn = async () => {
    try {
      setGoogleLoading(true);
      const { authUrl } = await apiGetGoogleSignInUrl();
      window.location.href = authUrl;
    } catch (err) {
      console.error('Failed to initiate Google Sign-In:', err);
      setGoogleLoading(false);
    }
  };

  const handleMicrosoftSignIn = async () => {
    try {
      setMicrosoftLoading(true);
      const { authUrl } = await apiGetMicrosoftSignInUrl();
      window.location.href = authUrl;
    } catch (err) {
      console.error('Failed to initiate Microsoft Sign-In:', err);
      setMicrosoftLoading(false);
    }
  };

  return (
    <div className="landing-page">
      <div className="landing-container">
        <div className="landing-hero">
          <h1 className="landing-title">
            <span className="landing-logo">Src'd</span>
          </h1>
          <p className="landing-subtitle">
            AI-powered deal sourcing for lower-middle-market PE firms
          </p>
          <p className="landing-description">
            Automate company discovery, scoring, and personalized outreach
          </p>
        </div>

        <div className="landing-actions">
          <Button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={googleLoading || microsoftLoading}
            className="landing-button landing-button-primary flex items-center justify-center gap-2"
          >
            {googleLoading ? (
              'Connecting...'
            ) : (
              <>
                <svg className="w-5 h-5" viewBox="0 0 24 24">
                  <path
                    fill="currentColor"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="currentColor"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="currentColor"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  />
                  <path
                    fill="currentColor"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  />
                </svg>
                Sign up with Google
              </>
            )}
          </Button>

          <Button
            type="button"
            variant="secondary"
            onClick={handleMicrosoftSignIn}
            disabled={googleLoading || microsoftLoading}
            className="landing-button flex items-center justify-center gap-2"
          >
            {microsoftLoading ? (
              'Connecting...'
            ) : (
              <>
                <svg className="w-5 h-5" viewBox="0 0 23 23" fill="none">
                  <path fill="#F25022" d="M0 0h11v11H0z"/>
                  <path fill="#7FBA00" d="M12 0h11v11H12z"/>
                  <path fill="#00A4EF" d="M0 12h11v11H0z"/>
                  <path fill="#FFB900" d="M12 12h11v11H12z"/>
                </svg>
                Sign up with Microsoft
              </>
            )}
          </Button>

          <div className="relative my-4 w-full">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-gray-300"></div>
            </div>
            <div className="relative flex justify-center text-sm">
              <span className="px-2 bg-gradient-to-br from-gray-50 via-slate-50 to-stone-50 text-gray-500">Or</span>
            </div>
          </div>

          <Link to="/signup" className="w-full sm:w-auto">
            <Button variant="secondary" className="landing-button w-full">
              Sign Up
            </Button>
          </Link>
          <Link to="/login" className="w-full sm:w-auto">
            <Button variant="secondary" className="landing-button w-full">
              Log In
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}

export default Landing;

