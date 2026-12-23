import { useEffect, useState } from 'react';
import { RefreshCw, ShieldCheck } from 'lucide-react';
import { supabase } from '../lib/supabase';

const consultarUsuarios = () =>
  supabase
    .from('usuarios')
    .select('id, nombre, email, rol')
    .order('nombre');

const ETIQUETAS_ROL = {
  admin: 'Administrador',
  operario: 'Operario',
  cliente: 'Cliente',
};

export default function AdministrarUsuarios({ usuarioActualId }) {
  const [usuarios, setUsuarios] = useState([]);
  const [busqueda, setBusqueda] = useState('');
  const [cargando, setCargando] = useState(true);
  const [promoviendoId, setPromoviendoId] = useState(null);
  const [error, setError] = useState(null);
  const [mensaje, setMensaje] = useState(null);

  const cargarUsuarios = async () => {
    setCargando(true);
    setError(null);
    setMensaje(null);
    try {
      const { data, error: errorConsulta } = await consultarUsuarios();
      if (errorConsulta) {
        console.error('Error cargando usuarios para administrar roles:', errorConsulta);
        setUsuarios([]);
        setError(errorConsulta.message);
      } else {
        setUsuarios(data || []);
      }
    } catch (errorConsulta) {
      console.error('Error cargando usuarios para administrar roles:', errorConsulta);
      setUsuarios([]);
      setError(
        errorConsulta instanceof Error
          ? errorConsulta.message
          : 'No se pudieron cargar los usuarios por un error de conexión.',
      );
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    let vigente = true;
    const cargarInicialmente = async () => {
      try {
        const { data, error: errorConsulta } = await consultarUsuarios();
        if (!vigente) return;

        if (errorConsulta) {
          console.error('Error cargando usuarios para administrar roles:', errorConsulta);
          setUsuarios([]);
          setError(errorConsulta.message);
        } else {
          setUsuarios(data || []);
          setError(null);
        }
      } catch (errorConsulta) {
        if (!vigente) return;
        console.error('Error cargando usuarios para administrar roles:', errorConsulta);
        setUsuarios([]);
        setError(
          errorConsulta instanceof Error
            ? errorConsulta.message
            : 'No se pudieron cargar los usuarios por un error de conexión.',
        );
      } finally {
        if (vigente) setCargando(false);
      }
    };

    cargarInicialmente();
    return () => {
      vigente = false;
    };
  }, []);

  const promoverUsuario = async (usuario) => {
    const nombre = usuario.nombre || usuario.email || 'este usuario';
    const confirmado = window.confirm(
      `¿Asignar el rol de administrador a ${nombre}? Tendrá acceso completo al panel interno.`,
    );
    if (!confirmado || promoviendoId) return;

    setPromoviendoId(usuario.id);
    setError(null);
    setMensaje(null);

    try {
      const { error: errorPromocion } = await supabase.rpc(
        'promover_usuario_a_admin',
        { p_usuario_id: usuario.id },
      );

      if (errorPromocion) {
        console.error('Error asignando rol de administrador:', errorPromocion);
        setError(errorPromocion.message);
        return;
      }

      setUsuarios((actuales) =>
        actuales.map((actual) =>
          actual.id === usuario.id ? { ...actual, rol: 'admin' } : actual,
        ),
      );
      setMensaje(
        `${nombre} ahora es administrador. Deberá volver a iniciar sesión para cargar el nuevo rol.`,
      );
    } catch (errorPromocion) {
      console.error('Error asignando rol de administrador:', errorPromocion);
      setError(
        errorPromocion instanceof Error
          ? errorPromocion.message
          : 'No se pudo actualizar el rol por un error de conexión.',
      );
    } finally {
      setPromoviendoId(null);
    }
  };

  const termino = busqueda.trim().toLocaleLowerCase();
  const usuariosVisibles = usuarios.filter((usuario) =>
    `${usuario.nombre || ''} ${usuario.email || ''} ${usuario.rol || ''}`
      .toLocaleLowerCase()
      .includes(termino),
  );

  return (
    <section className="panel orders-panel user-admin-panel">
      <div className="orders-heading">
        <div>
          <p className="eyebrow">ADMINISTRACIÓN</p>
          <h2>Usuarios registrados</h2>
          <p className="panel-description">
            Asigna acceso de administrador a usuarios existentes.
          </p>
        </div>
        <button
          className="button button-quiet"
          disabled={cargando || Boolean(promoviendoId)}
          onClick={cargarUsuarios}
          type="button"
        >
          <RefreshCw size={16} />
          <span>Actualizar</span>
        </button>
      </div>

      {error && (
        <div className="message message-error user-admin-message" role="alert">
          No se pudo cargar o actualizar el rol: {error}
          {error.includes('promover_usuario_a_admin') && (
            <span>Verifica que se haya aplicado la migración de roles.</span>
          )}
        </div>
      )}
      {mensaje && (
        <div className="message message-success user-admin-message" role="status">
          <ShieldCheck size={17} />
          <span>{mensaje}</span>
        </div>
      )}

      <div className="user-admin-toolbar">
        <label className="form-field" htmlFor="buscar-usuarios">
          <span className="form-label">Buscar por nombre, correo o rol</span>
          <input
            className="form-control"
            id="buscar-usuarios"
            onChange={(event) => setBusqueda(event.target.value)}
            placeholder="Ej.: nombre@correo.com"
            type="search"
            value={busqueda}
          />
        </label>
        <span className="user-admin-count">
          {usuariosVisibles.length} de {usuarios.length} usuarios
        </span>
      </div>

      {cargando ? (
        <div className="table-state">Cargando usuarios...</div>
      ) : usuariosVisibles.length === 0 ? (
        <div className="table-state table-empty">
          {usuarios.length === 0
            ? 'No hay usuarios registrados para mostrar.'
            : 'No hay usuarios que coincidan con la búsqueda.'}
        </div>
      ) : (
        <div className="table-scroll">
          <table className="orders-table user-admin-table">
            <thead>
              <tr>
                <th>Usuario</th>
                <th>Rol actual</th>
                <th>Acción</th>
              </tr>
            </thead>
            <tbody>
              {usuariosVisibles.map((usuario) => (
                <tr key={usuario.id}>
                  <td>
                    <span className="cell-primary">{usuario.nombre || 'Sin nombre'}</span>
                    <span className="cell-secondary">{usuario.email || 'Sin correo'}</span>
                  </td>
                  <td>
                    <span
                      className={`user-role-badge${usuario.rol === 'admin' ? ' user-role-admin' : ''}`}
                    >
                      {ETIQUETAS_ROL[usuario.rol] || usuario.rol || 'Sin rol'}
                    </span>
                  </td>
                  <td className="order-actions">
                    {usuario.rol === 'admin' ? (
                      <span className="user-admin-current">Ya es administrador</span>
                    ) : usuario.id === usuarioActualId ? (
                      <span className="user-admin-current">Tu cuenta</span>
                    ) : (
                      <button
                        className="button button-primary user-admin-promote"
                        disabled={Boolean(promoviendoId)}
                        onClick={() => promoverUsuario(usuario)}
                        type="button"
                      >
                        <ShieldCheck size={15} />
                        <span>
                          {promoviendoId === usuario.id
                            ? 'Actualizando...'
                            : 'Dar rol admin'}
                        </span>
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
