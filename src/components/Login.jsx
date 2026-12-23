import { useState } from 'react';
import { ArrowRight, LockKeyhole } from 'lucide-react';
import { supabase } from '../lib/supabase';

const limpiarUrlRecuperacion = () => {
  window.history.replaceState({}, document.title, window.location.pathname);
};

export default function Login({ esRecuperacion = false, onRecuperacionFinalizada }) {
  const [modo, setModo] = useState('ingreso');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmarPassword, setConfirmarPassword] = useState('');
  const [nombre, setNombre] = useState('');
  const [telefono, setTelefono] = useState('');
  const [error, setError] = useState(null);
  const [mensaje, setMensaje] = useState(null);
  const [loading, setLoading] = useState(false);
  const [passwordActualizada, setPasswordActualizada] = useState(false);
  const modoActual = esRecuperacion ? 'restablecer' : modo;

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setMensaje(null);

    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });
    if (error) setError(error.message);
    setLoading(false);
  };

  const handleRegistro = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setMensaje(null);

    const { data, error: errorRegistro } = await supabase.auth.signUp({
      email: email.trim().toLowerCase(),
      password,
      options: {
        data: { nombre: nombre.trim(), telefono: telefono.trim() },
      },
    });

    if (errorRegistro) {
      if (
        errorRegistro.code === 'user_already_exists' ||
        /already registered|already exists/i.test(errorRegistro.message)
      ) {
        setError('Ya existe una cuenta con ese correo. Inicia sesión o recupera la contraseña.');
        setLoading(false);
        return;
      }
      const mensajeError =
        errorRegistro.status === 429 || /rate limit/i.test(errorRegistro.message)
          ? 'Se enviaron demasiadas solicitudes de registro. Esperá unos minutos antes de intentar nuevamente.'
          : errorRegistro.message;
      setError(mensajeError);
      setLoading(false);
      return;
    }

    if (data.user?.identities && data.user.identities.length === 0) {
      setError('Ya existe una cuenta con ese correo. Inicia sesión o recupera la contraseña.');
      setLoading(false);
      return;
    }

    if (data.user && data.session) {
      const { error: errorPerfil } = await supabase.from('usuarios').insert({
        id: data.user.id,
        email: email.trim().toLowerCase(),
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

  const handleRecuperarPassword = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setMensaje(null);

    const { error } = await supabase.auth.resetPasswordForEmail(
      email.trim().toLowerCase(),
      { redirectTo: window.location.origin },
    );

    if (error) {
      setError(error.message);
    } else {
      setMensaje(
        'Si el correo está asociado a una cuenta, recibirás instrucciones para restablecer la contraseña.',
      );
    }
    setLoading(false);
  };

  const handleCambiarPassword = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setMensaje(null);

    if (password.length < 6) {
      setError('La contraseña debe tener al menos 6 caracteres.');
      setLoading(false);
      return;
    }
    if (password !== confirmarPassword) {
      setError('Las contraseñas no coinciden.');
      setLoading(false);
      return;
    }

    const { error } = await supabase.auth.updateUser({ password });
    if (error) {
      setError(error.message);
    } else {
      limpiarUrlRecuperacion();
      setPasswordActualizada(true);
      setMensaje('Tu contraseña se actualizó correctamente.');
    }
    setLoading(false);
  };

  const handleSubmit = (e) => {
    if (modoActual === 'ingreso') return handleLogin(e);
    if (modoActual === 'registro') return handleRegistro(e);
    if (modoActual === 'recuperar') return handleRecuperarPassword(e);
    return handleCambiarPassword(e);
  };

  const volverAlIngreso = () => {
    setModo('ingreso');
    setError(null);
    setMensaje(null);
    setPasswordActualizada(false);
    if (esRecuperacion && typeof onRecuperacionFinalizada === 'function') {
      limpiarUrlRecuperacion();
      onRecuperacionFinalizada();
    }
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
            {modoActual === 'ingreso'
              ? 'PORTAL DE CLIENTES Y PERSONAL'
              : modoActual === 'registro'
                ? 'NUEVA CUENTA'
                : modoActual === 'recuperar'
                  ? 'RECUPERACIÓN DE CUENTA'
                  : 'RESTABLECER CONTRASEÑA'}
          </p>
          <h2>
            {modoActual === 'ingreso'
              ? 'Bienvenido'
              : modoActual === 'registro'
                ? 'Crear cuenta'
                : modoActual === 'recuperar'
                  ? 'Recuperar contraseña'
                  : passwordActualizada
                    ? 'Contraseña actualizada'
                    : 'Nueva contraseña'}
          </h2>
          <p className="auth-description">
            {modoActual === 'ingreso'
              ? 'Ingresá para seguir tu reparación o administrar el taller.'
              : modoActual === 'registro'
                ? 'Registrate para consultar el avance de tu motor.'
                : modoActual === 'recuperar'
                  ? 'Te enviaremos instrucciones al correo asociado a tu cuenta.'
                  : passwordActualizada
                    ? 'Ya puedes continuar al portal con tu nueva contraseña.'
                    : 'Ingresa y confirma tu nueva contraseña.'}
          </p>

          {modoActual === 'ingreso' || modoActual === 'registro' ? (
            <div className="auth-tabs" role="tablist" aria-label="Opciones de acceso">
              <button
                type="button"
                className={modoActual === 'ingreso' ? 'is-active' : ''}
                onClick={() => {
                  setModo('ingreso');
                  setError(null);
                  setMensaje(null);
                }}
                role="tab"
                aria-selected={modoActual === 'ingreso'}
              >
                Iniciar sesión
              </button>
              <button
                type="button"
                className={modoActual === 'registro' ? 'is-active' : ''}
                onClick={() => {
                  setModo('registro');
                  setError(null);
                  setMensaje(null);
                }}
                role="tab"
                aria-selected={modoActual === 'registro'}
              >
                Registrarme
              </button>
            </div>
          ) : (
            !passwordActualizada && (
              <button
                className="auth-inline-action auth-back-action"
                onClick={volverAlIngreso}
                type="button"
              >
                Volver a iniciar sesión
              </button>
            )
          )}

          {modoActual === 'restablecer' && passwordActualizada ? (
            <>
              {mensaje && (
                <div className="message message-success" role="status">
                  {mensaje}
                </div>
              )}
              <button
                className="button button-primary auth-submit"
                onClick={() => {
                  setModo('ingreso');
                  setPasswordActualizada(false);
                  onRecuperacionFinalizada?.();
                }}
                type="button"
              >
                <span>Continuar al portal</span>
                <ArrowRight size={17} />
              </button>
            </>
          ) : (
            <form onSubmit={handleSubmit} className="auth-form">
              {modoActual === 'registro' && (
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
              {modoActual !== 'restablecer' && (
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
                    autoComplete="email"
                    required
                    className="form-control"
                  />
                </div>
              )}
              {(modoActual === 'ingreso' || modoActual === 'registro') && (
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
                    autoComplete={modoActual === 'registro' ? 'new-password' : 'current-password'}
                    required
                    className="form-control"
                  />
                </div>
              )}
              {modoActual === 'restablecer' && (
                <>
                  <div className="form-field">
                    <label className="form-label" htmlFor="new-password">Nueva contraseña</label>
                    <input
                      id="new-password"
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      autoComplete="new-password"
                      minLength={6}
                      required
                      className="form-control"
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label" htmlFor="confirm-password">Confirmar contraseña</label>
                    <input
                      id="confirm-password"
                      type="password"
                      value={confirmarPassword}
                      onChange={(e) => setConfirmarPassword(e.target.value)}
                      autoComplete="new-password"
                      minLength={6}
                      required
                      className="form-control"
                    />
                  </div>
                </>
              )}
              {modoActual === 'ingreso' && (
                <button
                  className="auth-inline-action"
                  onClick={() => {
                    setModo('recuperar');
                    setError(null);
                    setMensaje(null);
                  }}
                  type="button"
                >
                  ¿Olvidaste tu contraseña?
                </button>
              )}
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
                    ? 'Procesando...'
                    : modoActual === 'ingreso'
                      ? 'Iniciar sesión'
                      : modoActual === 'registro'
                        ? 'Crear cuenta'
                        : modoActual === 'recuperar'
                          ? 'Enviar enlace de recuperación'
                          : 'Actualizar contraseña'}
                </span>
                {!loading && <ArrowRight size={17} />}
              </button>
            </form>
          )}

          {modoActual !== 'restablecer' && (
            <p className="auth-note">
              Si tienes problemas para ingresar, comunícate con el administrador
              del taller.
            </p>
          )}
        </div>
      </section>
      <footer className="auth-footer">Paci e Hijos · Rectificadora de motores</footer>
    </main>
  );
}
