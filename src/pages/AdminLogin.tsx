import { useState } from 'react';
import type { FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { LuArrowLeft, LuEye, LuEyeOff, LuSailboat } from 'react-icons/lu';
import { useAuth } from '../contexts/AuthContext';
import './AdminLogin.css';

const AdminLogin = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const { login, currentUser } = useAuth();
  const navigate = useNavigate();
  const { state } = useLocation();
  const destination = typeof state?.from === 'string' && state.from.startsWith('/admin/')
    ? state.from : '/admin/dashboard';

  if (currentUser) return <Navigate to={destination} replace />;

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      await login(email.trim(), password);
      navigate(destination, { replace: true });
    } catch (err) {
      setError('Failed to log in. Please check your credentials.');
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="admin-login">
      <div className="login-scene" aria-hidden="true" />
      <div className="login-area">
        <form onSubmit={handleSubmit}>
          <div className="login-brand"><LuSailboat /> Smart Living</div>
          <h1>Control panel</h1>
          <p>Sign in to manage photos, posts and inquiries.</p>
          {error && <div role="alert">{error}</div>}
          <label>Email address
            <input
              type="email"
              id="email"
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              placeholder="you@example.com"
            />
          </label>

          <label htmlFor="password">Password</label>
          <div className="login-password">
            <input
              type={showPassword ? 'text' : 'password'}
              id="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              placeholder="••••••••"
            />
            <button type="button" aria-label={showPassword ? 'Hide password' : 'Show password'}
              onClick={() => setShowPassword(!showPassword)}>
              {showPassword ? <LuEyeOff /> : <LuEye />}
            </button>
          </div>

          <button type="submit" className="login-button" disabled={loading}>
            {loading ? 'Signing in…' : 'Sign in'}
          </button>
          <Link to="/"><LuArrowLeft /> Back to website</Link>
        </form>
      </div>
    </div>
  );
};

export default AdminLogin;

