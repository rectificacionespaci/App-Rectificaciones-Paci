import { useState } from 'react';
import { ArrowRight, LockKeyhole } from 'lucide-react';
import { supabase } from '../lib/supabase';

export default function Login() {
  const [modo, setModo] = useState('ingreso');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [nombre, setNombre] = useState('');
  const [telefono, setTelefono] = useState('');
  const [error, setError] = useState(null);
  const [mensaje, setMensaje] = useState(null);
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setMensaje(null);

    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) setError(error.message);
    setLoading(false);
  };

  const handleRegistro = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setMensaje(null);

    const { data, error: errorRegistro } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { nombre: nombre.trim(), telefono: telefono.trim() },
      },
    });

    if (errorRegistro) {
      const mensajeError =
        errorRegistro.status === 429 || /rate limit/i.test(errorRegistro.message)
          ? 'Se enviaron demasiadas solicitudes de registro. Esperá unos minutos antes de intentar nuevamente.'
          : errorRegistro.message;
      setError(mensajeError);
      setLoading(false);
      return;
    }

    if (data.user && data.session) {
      const { error: errorPerfil } = await supabase.from('usuarios').insert({
        id: data.user.id,
        email,
        nombre: nombre.trim(),
        telefono: telefono.trim() || null,
        rol: 'cliente',
      });

      if (errorPerfil && errorPerfil.code !== '23505') {
        setError(`La cuenta fue creada, pero no se pudo guardar el perfil: ${errorPerfil.message}`);
        setLoading(false);
        return;
      }
    }

    setMensaje(
      data.session
        ? 'Tu cuenta fue creada. Ya puedes consultar tus órdenes.'
        : 'Revisa tu correo para confirmar la cuenta antes de iniciar sesión.',
    );
    setLoading(false);
  };

  return (
    <main className="auth-page">
      <section className="auth-shell">
        <div className="auth-brand-panel">
          <div className="auth-logo-wrap">
            <img
              src="/taller-paci-logo.png"
              alt="Paci e Hijos Rectificadora"
              className="auth-logo"
            />
          </div>
          <span className="auth-brand-label">RECTIFICACIÓN DE MOTORES</span>
          <h1>Precisión en cada trabajo.</h1>
          <p>
            Una vista clara para organizar órdenes, seguir cada etapa y mantener
            toda la información del taller a mano.
          </p>
          <div className="auth-brand-footer">
            <span className="auth-brand-dot" />
            Gestión interna del taller
          </div>
        </div>

        <div className="auth-form-panel">
          <div className="auth-heading-icon">
            <LockKeyhole size={20} />
          </div>
          <p className="eyebrow">
            {modo === 'ingreso' ? 'PORTAL DE CLIENTES Y PERSONAL' : 'NUEVA CUENTA'}
          </p>
          <h2>{modo === 'ingreso' ? 'Bienvenido' : 'Crear cuenta'}</h2>
          <p className="auth-description">
            {modo === 'ingreso'
              ? 'Ingresá para seguir tu reparación o administrar el taller.'
              : 'Registrate para consultar el avance de tu motor.'}
          </p>

          <div className="auth-tabs" role="tablist" aria-label="Opciones de acceso">
            <button
              type="button"
              className={modo === 'ingreso' ? 'is-active' : ''}
              onClick={() => {
                setModo('ingreso');
                setError(null);
                setMensaje(null);
              }}
              role="tab"
              aria-selected={modo === 'ingreso'}
            >
              Iniciar sesión
            </button>
            <button
              type="button"
              className={modo === 'registro' ? 'is-active' : ''}
              onClick={() => {
                setModo('registro');
                setError(null);
                setMensaje(null);
              }}
              role="tab"
              aria-selected={modo === 'registro'}
            >
              Registrarme
            </button>
          </div>

          <form
            onSubmit={modo === 'ingreso' ? handleLogin : handleRegistro}
            className="auth-form"
          >
            {modo === 'registro' && (
              <div className="auth-registration-grid">
                <div className="form-field">
                  <label className="form-label" htmlFor="register-name">Nombre y apellido</label>
                  <input
                    id="register-name"
                    type="text"
                    placeholder="Ej. Juan Pérez"
                    value={nombre}
                    onChange={(e) => setNombre(e.target.value)}
                    autoComplete="name"
                    required
                    className="form-control"
                  />
                </div>
                <div className="form-field">
                  <label className="form-label" htmlFor="register-phone">Teléfono</label>
                  <input
                    id="register-phone"
                    type="tel"
                    placeholder="+54 9 ..."
                    value={telefono}
                    onChange={(e) => setTelefono(e.target.value)}
                    autoComplete="tel"
                    className="form-control"
                  />
                </div>
              </div>
            )}
            <div className="form-field">
              <label className="form-label" htmlFor="login-email">
                Correo electrónico
              </label>
              <input
                id="login-email"
                type="email"
                placeholder="nombre@taller.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="username"
                required
                className="form-control"
              />
            </div>
            <div className="form-field">
              <label className="form-label" htmlFor="login-password">
                Contraseña
              </label>
              <input
                id="login-password"
                type="password"
                placeholder="Ingresa tu contraseña"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                required
                className="form-control"
              />
            </div>
            {error && (
              <div className="message message-error" role="alert">
                {error}
              </div>
            )}
            {mensaje && (
              <div className="message message-success" role="status">
                {mensaje}
              </div>
            )}
            <button type="submit" className="button button-primary auth-submit" disabled={loading}>
              <span>
                {loading
                  ? (modo === 'ingreso' ? 'Ingresando...' : 'Creando cuenta...')
                  : (modo === 'ingreso' ? 'Iniciar sesión' : 'Crear cuenta')}
              </span>
              {!loading && <ArrowRight size={17} />}
            </button>
          </form>

          <p className="auth-note">
            Si tienes problemas para ingresar, comunícate con el administrador
            del taller.
          </p>
        </div>
      </section>
      <footer className="auth-footer">Paci e Hijos · Rectificadora de motores</footer>
    </main>
  );
}
