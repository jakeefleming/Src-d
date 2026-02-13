import { useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuthStore } from '../stores/authStore';

function AuthCallback() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { setAuth } = useAuthStore();

  useEffect(() => {
    const token = searchParams.get('token');
    const userParam = searchParams.get('user');

    if (token && userParam) {
      try {
        const user = JSON.parse(decodeURIComponent(userParam));
        
        // Set auth state
        setAuth(token, user);
        
        // Sync to user store
        import('../stores/userStore.js').then(({ useUserStore }) => {
          useUserStore.setState({ user });
        });
        
        // Check if profile is set up (has companyName)
        const isProfileSetUp = user?.companyName && user.companyName.trim() !== '';
        
        // Redirect to investor profile if not set up, otherwise to dashboard
        if (!isProfileSetUp) {
          navigate('/investor-profile', { replace: true });
        } else {
          navigate('/', { replace: true });
        }
      } catch (error) {
        console.error('Failed to parse user data:', error);
        navigate('/login?error=callback_failed', { replace: true });
      }
    } else {
      // Missing token or user data
      navigate('/login?error=callback_failed', { replace: true });
    }
  }, [searchParams, navigate, setAuth]);

  return (
    <div className="auth-page">
      <div className="auth-container">
        <div className="text-center">
          <p>Completing sign in...</p>
        </div>
      </div>
    </div>
  );
}

export default AuthCallback;
