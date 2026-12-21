import { Fragment, useCallback, useEffect, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  ClipboardList,
  LogOut,
  Wrench,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import NuevaOrdenForm from '../components/NuevaOrdenForm';
import FotosOrden from '../components/FotosOrden';

const ESTADOS = [
  { value: 'ingresado', label: 'Ingresado' },
  { value: 'desarme_y_diagnostico', label: 'Desarme y diagnóstico' },
  { value: 'esperando_aprobacion', label: 'Esperando aprobación' },
  { value: 'en_rectificacion', label: 'En rectificación' },
  { value: 'control_calidad', label: 'Control de calidad' },
  { value: 'listo_para_retirar', label: 'Listo para retirar' },
  { value: 'entregado', label: 'Entregado' },
];

export default function PanelAdmin({ perfil, onCerrarSesion }) {
  const [ordenes, setOrdenes] = useState([]);
  const [filtroEstado, setFiltroEstado] = useState('todos');
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState(null);
  const [ordenExpandidaId, setOrdenExpandidaId] = useState(null);

  const obtenerOrdenes = useCallback(async () => {
    const construirQuery = (conJoin) => {
      let q = supabase
        .from('ordenes_trabajo')
        .select(conJoin ? '*, cliente:usuarios!cliente_id(nombre, telefono)' : '*')
        .order('fecha_ingreso', { ascending: false });

      if (filtroEstado !== 'todos') {
        q = q.eq('estado', filtroEstado);
      }
      return q;
    };

    let { data, error } = await construirQuery(true);

    if (error) {
      const retry = await construirQuery(false);
      if (retry.error) {
        console.error('Error cargando órdenes:', retry.error);
        return { data: [], error: retry.error.message };
      }
      data = retry.data;
    }

    return { data: data || [], error: null };
  }, [filtroEstado]);

  const aplicarResultadoOrdenes = useCallback(({ data, error }) => {
    if (error) {
      setErrorCarga(error);
      setOrdenes([]);
    } else {
      setErrorCarga(null);
      setOrdenes(data);
    }
    setCargando(false);
  }, []);

  useEffect(() => {
    let vigente = true;
    obtenerOrdenes().then((resultado) => {
      if (vigente) aplicarResultadoOrdenes(resultado);
    });

    return () => {
      vigente = false;
    };
  }, [aplicarResultadoOrdenes, obtenerOrdenes]);

  const recargarOrdenes = () => {
    setCargando(true);
    setErrorCarga(null);
    obtenerOrdenes().then(aplicarResultadoOrdenes);
  };

  const cambiarEstado = async (orden, nuevoEstado) => {
    const estadoAnterior = orden.estado;
    if (estadoAnterior === nuevoEstado) return;

    const { error: errUpdate } = await supabase
      .from('ordenes_trabajo')
      .update({
        estado: nuevoEstado,
        fecha_entrega_real: nuevoEstado === 'entregado' ? new Date().toISOString() : null,
      })
      .eq('id', orden.id);

    if (errUpdate) {
      alert('Error al actualizar estado: ' + errUpdate.message);
      return;
    }

    const { error: errHist } = await supabase.from('historial_estados').insert({
      orden_id: orden.id,
      estado_anterior: estadoAnterior,
      estado_nuevo: nuevoEstado,
      cambiado_por: perfil?.id ?? null,
    });

    if (errHist) {
      console.warn('Orden actualizada, pero falló historial_estados:', errHist.message);
    }

    recargarOrdenes();
  };

  const cerrarSesion = async () => {
    if (typeof onCerrarSesion === 'function') {
      await onCerrarSesion();
      return;
    }
    await supabase.auth.signOut();
  };

  const handleOrdenCreada = (nuevaOrden) => {
    if (!nuevaOrden) {
      recargarOrdenes();
      return;
    }
    const coincideFiltro =
      filtroEstado === 'todos' || nuevaOrden.estado === filtroEstado;

    if (coincideFiltro) {
      setOrdenes((prev) => [nuevaOrden, ...prev]);
    } else {
      setCargando(true);
      setFiltroEstado('todos');
    }
  };

  const cambiarFiltro = (e) => {
    setCargando(true);
    setErrorCarga(null);
    setFiltroEstado(e.target.value);
  };

  const enProceso = ordenes.filter(
    (orden) =>
      !['entregado', 'listo_para_retirar'].includes(orden.estado),
  ).length;
  const listasParaRetirar = ordenes.filter(
    (orden) => orden.estado === 'listo_para_retirar',
  ).length;

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand-lockup">
            <img
              className="brand-logo"
              src="/taller-paci-logo.png"
              alt="Paci e Hijos Rectificadora"
            />
            <div className="brand-copy">
              <span className="brand-eyebrow">RECTIFICACIÓN DE MOTORES</span>
              <strong>Panel de gestión</strong>
            </div>
          </div>

          <div className="account-menu">
            <div className="account-avatar" aria-hidden="true">
              {(perfil?.nombre || perfil?.email || 'U').slice(0, 1).toUpperCase()}
            </div>
            <div className="account-copy">
              <strong>{perfil?.nombre || perfil?.email || 'Usuario'}</strong>
              <span>{perfil?.rol || 'Personal del taller'}</span>
            </div>
            <button className="button button-quiet" onClick={cerrarSesion} type="button">
              <LogOut size={17} />
              <span>Cerrar sesión</span>
            </button>
          </div>
        </div>
      </header>

      <main className="dashboard">
        <section className="welcome-row">
          <div>
            <p className="eyebrow">OPERACIONES</p>
            <h1>Órdenes de trabajo</h1>
            <p className="welcome-description">
              Seguimiento y gestión de los trabajos del taller.
            </p>
          </div>
          <div className="welcome-mark" aria-hidden="true">
            <Wrench size={24} />
          </div>
        </section>

        <section className="metrics-grid" aria-label="Resumen de órdenes">
          <article className="metric-card">
            <span className="metric-icon metric-icon-dark">
              <ClipboardList size={20} />
            </span>
            <div>
              <span className="metric-label">Órdenes en pantalla</span>
              <strong className="metric-value">{ordenes.length}</strong>
            </div>
          </article>
          <article className="metric-card">
            <span className="metric-icon metric-icon-red">
              <Wrench size={20} />
            </span>
            <div>
              <span className="metric-label">En proceso</span>
              <strong className="metric-value">{enProceso}</strong>
            </div>
          </article>
          <article className="metric-card">
            <span className="metric-icon metric-icon-green">
              <CheckCircle2 size={20} />
            </span>
            <div>
              <span className="metric-label">Listas para retirar</span>
              <strong className="metric-value">{listasParaRetirar}</strong>
            </div>
          </article>
        </section>

        <section className="workspace-section">
          <NuevaOrdenForm
            onOrdenCreada={handleOrdenCreada}
          />
        </section>

        <section className="panel orders-panel">
          <div className="orders-heading">
            <div>
              <p className="eyebrow">TALLER</p>
              <h2>Órdenes recientes</h2>
              <p className="panel-description">
                Consulta el estado y la información de cada trabajo.
              </p>
            </div>
            <div className="filter-control">
              <label htmlFor="filtro-estado">Filtrar por estado</label>
              <select
                id="filtro-estado"
                value={filtroEstado}
                onChange={cambiarFiltro}
              >
                <option value="todos">Todos los estados</option>
                {ESTADOS.map((estado) => (
                  <option key={estado.value} value={estado.value}>
                    {estado.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {errorCarga && (
            <div className="message message-error" role="alert">
              No se pudieron cargar las órdenes: {errorCarga}
            </div>
          )}

          {cargando ? (
            <div className="table-state">Cargando órdenes...</div>
          ) : ordenes.length === 0 ? (
            <div className="table-state table-empty">
              <ClipboardList size={26} />
              <strong>No hay órdenes para mostrar</strong>
              <span>Prueba con otro filtro o registra un nuevo trabajo.</span>
            </div>
          ) : (
            <div className="table-scroll">
              <table className="orders-table">
                <thead>
                  <tr>
                    <th>Código</th>
                    <th>Cliente</th>
                    <th>Vehículo / motor</th>
                    <th>Estado</th>
                    <th>Fotos</th>
                  </tr>
                </thead>
                <tbody>
                  {ordenes.map((orden) => {
                    const estaAbierta = ordenExpandidaId === orden.id;
                    const codigo =
                      orden.codigo_seguimiento || `#${orden.id.slice(0, 8)}`;

                    return (
                      <Fragment key={orden.id}>
                        <tr className="order-row">
                          <td>
                            <span className="order-code">{codigo}</span>
                          </td>
                          <td>
                            <span className="cell-primary">
                              {orden.cliente?.nombre || orden.cliente_nombre || '—'}
                            </span>
                            {(orden.cliente?.telefono || orden.cliente_telefono) && (
                              <span className="cell-secondary">
                                {orden.cliente?.telefono || orden.cliente_telefono}
                              </span>
                            )}
                          </td>
                          <td>
                            <span className="cell-primary">
                              {orden.vehiculo_motor || orden.motor_marca_modelo || '—'}
                            </span>
                            {orden.patente_o_serie && (
                              <span className="cell-secondary">
                                {orden.patente_o_serie}
                              </span>
                            )}
                          </td>
                          <td>
                            <select
                              className="status-select"
                              value={orden.estado}
                              onChange={(e) => cambiarEstado(orden, e.target.value)}
                              aria-label={`Cambiar estado de ${codigo}`}
                            >
                              {ESTADOS.map((estado) => (
                                <option key={estado.value} value={estado.value}>
                                  {estado.label}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td>
                            <button
                              className={`button button-photo${estaAbierta ? ' is-open' : ''}`}
                              type="button"
                              onClick={() =>
                                setOrdenExpandidaId((actual) =>
                                  actual === orden.id ? null : orden.id,
                                )
                              }
                              aria-expanded={estaAbierta}
                              aria-label={`${estaAbierta ? 'Ocultar' : 'Ver'} fotos de ${codigo}`}
                            >
                              <Camera size={16} />
                              <span>{estaAbierta ? 'Ocultar' : 'Ver fotos'}</span>
                            </button>
                          </td>
                        </tr>
                        {estaAbierta && (
                          <tr className="photos-row">
                            <td colSpan={5}>
                              <FotosOrden
                                ordenId={orden.id}
                                perfilId={perfil?.id}
                              />
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
        <footer className="dashboard-footer">
          <span>Paci e Hijos · Rectificadora de motores</span>
          <span>Gestión de órdenes de trabajo</span>
        </footer>
      </main>
    </div>
  );
}
