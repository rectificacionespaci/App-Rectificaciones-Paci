import { useCallback, useEffect, useState } from 'react';
import { supabase } from './lib/supabase';
import Login from './components/Login';
import PanelAdmin from './pages/PanelAdmin';
import PanelCliente from './pages/PanelCliente';

export default function App() {
  const [session, setSession] = useState(null);
  const [perfil, setPerfil] = useState(null);
  const [cargando, setCargando] = useState(true);

  const cargarPerfil = useCallback(async (userId) => {
    setCargando(true);
    const { data } = await supabase
      .from('usuarios')
      .select('*')
      .eq('id', userId)
      .single();
    setPerfil(data);
    setCargando(false);
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      if (session) cargarPerfil(session.user.id);
      else setCargando(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      if (session) cargarPerfil(session.user.id);
      else {
        setPerfil(null);
        setCargando(false);
      }
    });

    return () => subscription.unsubscribe();
  }, [cargarPerfil]);

  if (cargando) {
    return (
      <main className="loading-screen">
        <img src="/taller-paci-logo.png" alt="" className="loading-logo" />
        <span className="loading-spinner" aria-hidden="true" />
        <p>Preparando el panel...</p>
      </main>
    );
  }
  if (!session) return <Login />;
  if (!perfil || !['admin', 'operario', 'cliente'].includes(perfil.rol)) {
    return (
      <main className="access-denied">
        <img src="/taller-paci-logo.png" alt="Paci e Hijos Rectificadora" />
        <p className="eyebrow">ACCESO RESTRINGIDO</p>
        <h1>Tu cuenta no tiene permisos de taller.</h1>
        <p>
          Inicia sesión con una cuenta habilitada para continuar.
        </p>
        <button
          className="button button-primary"
          onClick={() => supabase.auth.signOut()}
          type="button"
        >
          Cerrar sesión
        </button>
      </main>
    );
  }

  if (perfil.rol === 'cliente') {
    return <PanelCliente perfil={perfil} />;
  }

  return <PanelAdmin perfil={perfil} />;
}
