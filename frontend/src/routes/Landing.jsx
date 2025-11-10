import { Link } from 'react-router-dom';
import Button from '../components/Button';
import './Landing.css';

function Landing() {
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
          <Link to="/signup">
            <Button className="landing-button landing-button-primary">
              Sign Up
            </Button>
          </Link>
          <Link to="/login">
            <Button variant="secondary" className="landing-button">
              Log In
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}

export default Landing;

