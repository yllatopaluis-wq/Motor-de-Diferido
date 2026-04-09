import { useState } from 'react';

export const LoginForm = ({ onSubmit, loading, errorMessage }) => {
  const [form, setForm] = useState({
    username: '',
    password: ''
  });

  const handleChange = (field, value) => {
    setForm((current) => ({
      ...current,
      [field]: value
    }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    await onSubmit(form);
  };

  return (
    <main className="login-shell">
      <section className="login-card">
        <p className="eyebrow">Revenue Recognition</p>
        <h1>Acceso al sistema</h1>
        <p className="hero-copy login-copy">
          Ingresa con tu usuario y rol para acceder al tablero de diferidos o al formulario de ajustes.
        </p>

        {errorMessage ? <section className="error-banner">{errorMessage}</section> : null}

        <form className="login-form" onSubmit={handleSubmit}>
          <label>
            Usuario
            <input
              value={form.username}
              onChange={(event) => handleChange('username', event.target.value)}
              required
            />
          </label>

          <label>
            Contrasena
            <input
              type="password"
              value={form.password}
              onChange={(event) => handleChange('password', event.target.value)}
              required
            />
          </label>

          <button className="primary-button" type="submit" disabled={loading}>
            {loading ? 'Ingresando...' : 'Ingresar'}
          </button>
        </form>
      </section>
    </main>
  );
};
