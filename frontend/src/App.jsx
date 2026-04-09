import { useEffect, useState } from 'react';
import { fetchCurrentUser, login } from './api/diferidos';
import { AppShell } from './components/AppShell';
import { LoginForm } from './components/LoginForm';
import { Dashboard } from './pages/Dashboard';
import { AdjustmentPage } from './pages/AdjustmentPage';
import './styles/global.css';

const loadStoredUser = () => {
  const user = window.localStorage.getItem('auth_user');
  return user ? JSON.parse(user) : null;
};

export default function App() {
  const [user, setUser] = useState(loadStoredUser());
  const [currentView, setCurrentView] = useState('dashboard');
  const [loadingLogin, setLoadingLogin] = useState(false);
  const [authError, setAuthError] = useState('');
  const [message, setMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    const token = window.localStorage.getItem('auth_token');

    if (!token || !user) {
      return;
    }

    fetchCurrentUser().catch(() => {
      window.localStorage.removeItem('auth_token');
      window.localStorage.removeItem('auth_user');
      setUser(null);
    });
  }, []);

  useEffect(() => {
    if (user?.role === 'CONSULTA' && currentView === 'adjustments') {
      setCurrentView('dashboard');
    }
  }, [currentView, user]);

  const handleLogin = async (credentials) => {
    setLoadingLogin(true);
    setAuthError('');

    try {
      const result = await login(credentials);
      window.localStorage.setItem('auth_token', result.token);
      window.localStorage.setItem('auth_user', JSON.stringify(result.user));
      setUser(result.user);
      setCurrentView('dashboard');
    } catch (error) {
      setAuthError(error?.response?.data?.message || 'No se pudo iniciar sesion.');
    } finally {
      setLoadingLogin(false);
    }
  };

  const handleLogout = () => {
    window.localStorage.removeItem('auth_token');
    window.localStorage.removeItem('auth_user');
    setUser(null);
    setCurrentView('dashboard');
    setMessage('');
    setErrorMessage('');
  };

  if (!user) {
    return <LoginForm onSubmit={handleLogin} loading={loadingLogin} errorMessage={authError} />;
  }

  return (
    <AppShell
      user={user}
      currentView={currentView}
      onChangeView={setCurrentView}
      onLogout={handleLogout}
    >
      {message ? <section className="success-banner">{message}</section> : null}
      {errorMessage ? <section className="error-banner">{errorMessage}</section> : null}

      {currentView === 'dashboard' ? (
        <Dashboard onErrorMessage={setErrorMessage} onSuccessMessage={setMessage} />
      ) : (
        <AdjustmentPage onErrorMessage={setErrorMessage} onSuccessMessage={setMessage} />
      )}
    </AppShell>
  );
}
