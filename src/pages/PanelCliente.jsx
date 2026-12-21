import { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  ClipboardCheck,
  LogOut,
  MapPin,
  Wrench,
  Camera,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import SolicitudClienteForm from '../components/SolicitudClienteForm';

const ESTADOS = [
  { value: 'ingresado', label: 'Ingresado', descripcion: 'Recibimos tu motor.' },
  { value: 'desarme_y_diagnostico', label: 'Desarme y diagnóstico', descripcion: 'Estamos revisando el estado interno.' },
  { value: 'esperando_aprobacion', label: 'Esperando aprobación', descripcion: 'Necesitamos validar el trabajo o presupuesto.' },
  { value: 'en_rectificacion', label: 'En rectificación', descripcion: 'El motor está siendo rectificado.' },
  { value: 'control_calidad', label: 'Control de calidad', descripcion: 'Estamos verificando cada reparación.' },
  { value: 'listo_para_retirar', label: 'Listo para retirar', descripcion: 'Tu motor está preparado para retirar.' },
  { value: 'entregado', label: 'Entregado', descripcion: 'El trabajo fue entregado.' },
];

function estadoInfo(valor) {
  return ESTADOS.find((estado) => estado.value === valor) || {
    value: valor,
    label: valor || 'Ingresado',
    descripcion: 'Tu reparación tiene novedades.',
  };
}

function formatoFecha(fecha) {
  if (!fecha) return 'Sin fecha';
  return new Intl.DateTimeFormat('es-AR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(fecha));
}

export default function PanelCliente({ perfil }) {
  const [ordenes, setOrdenes] = useState([]);
  const [ordenActivaId, setOrdenActivaId] = useState(null);
  const [historial, setHistorial] = useState([]);
  const [fotos, setFotos] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(null);
  const [mostrarNotificaciones, setMostrarNotificaciones] = useState(false);

  const cargarDatos = useCallback(async () => {
    setCargando(true);
    setError(null);

    const { data: misOrdenes, error: errorOrdenes } = await supabase
      .from('ordenes_trabajo')
      .select('*')
      .eq('cliente_id', perfil.id)
      .order('fecha_ingreso', { ascending: false });

    if (errorOrdenes) {
      setError(errorOrdenes.message);
      setCargando(false);
      return;
    }

    const lista = misOrdenes || [];
    setOrdenes(lista);
    setOrdenActivaId((actual) =>
      lista.some((orden) => orden.id === actual) ? actual : lista[0]?.id || null,
    );

    if (lista.length > 0) {
      const ids = lista.map((orden) => orden.id);
      const { data: cambios } = await supabase
        .from('historial_estados')
        .select('*')
        .in('orden_id', ids)
        .order('created_at', { ascending: false })
        .limit(20);
      setHistorial(cambios || []);
    } else {
      setHistorial([]);
    }

    setCargando(false);
  }, [perfil.id]);

  useEffect(() => {
    let activo = true;
    queueMicrotask(() => {
      if (activo) cargarDatos();
    });

    const canal = supabase
      .channel(`cliente-${perfil.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'ordenes_trabajo', filter: `cliente_id=eq.${perfil.id}` },
        () => {
          if (activo) cargarDatos();
        },
      )
      .subscribe();

    return () => {
      activo = false;
      supabase.removeChannel(canal);
    };
  }, [cargarDatos, perfil.id]);

  useEffect(() => {
    let vigente = true;
    if (!ordenActivaId) return () => undefined;

    supabase
      .from('orden_fotos')
      .select('*')
      .eq('orden_id', ordenActivaId)
      .order('created_at', { ascending: false })
      .then(async ({ data, error: errorFotos }) => {
        if (!vigente || errorFotos || !data?.length) return;
        const paths = data.map((foto) => foto.storage_path);
        const { data: signed } = await supabase.storage
          .from('ordenes-fotos')
          .createSignedUrls(paths, 3600);
        if (!vigente) return;
        const urls = new Map((signed || []).map((item) => [item.path, item.signedUrl]));
        setFotos(data.map((foto) => ({ ...foto, url: urls.get(foto.storage_path) || null })));
      });

    return () => {
      vigente = false;
    };
  }, [ordenActivaId]);

  const ordenActiva = ordenes.find((orden) => orden.id === ordenActivaId) || ordenes[0];
  const estadoActual = estadoInfo(ordenActiva?.estado);
  const indiceEstado = ESTADOS.findIndex((estado) => estado.value === estadoActual.value);

  const novedades = historial.map((cambio) => {
    const orden = ordenes.find((item) => item.id === cambio.orden_id);
    return {
      id: cambio.id,
      titulo: `Nueva etapa: ${estadoInfo(cambio.estado_nuevo).label}`,
      detalle: orden?.vehiculo_motor || orden?.motor_marca_modelo || 'Tu motor',
      fecha: cambio.created_at,
      codigo: orden?.codigo_seguimiento || `#${orden?.id?.slice(0, 8)}`,
    };
  });

  const handleSolicitudCreada = (nuevaOrden) => {
    setOrdenActivaId(nuevaOrden.id);
    cargarDatos();
  };

  return (
    <div className="app-shell client-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand-lockup">
            <img className="brand-logo" src="/taller-paci-logo.png" alt="Paci e Hijos Rectificadora" />
            <div className="brand-copy">
              <span className="brand-eyebrow">RECTIFICACIÓN DE MOTORES</span>
              <strong>Portal del cliente</strong>
            </div>
          </div>

          <div className="account-menu client-account">
            <button
              type="button"
              className="notification-button"
              aria-label="Ver notificaciones"
              aria-expanded={mostrarNotificaciones}
              onClick={() => setMostrarNotificaciones((actual) => !actual)}
            >
              <Bell size={18} />
              {novedades.length > 0 && <span>{novedades.length}</span>}
            </button>
            {mostrarNotificaciones && (
              <div className="notification-popover">
                <div className="notification-heading">
                  <strong>Notificaciones</strong>
                  <span>{novedades.length} novedades</span>
                </div>
                {novedades.length === 0 ? (
                  <p>Todavía no hay novedades.</p>
                ) : (
                  novedades.slice(0, 5).map((novedad) => (
                    <article key={novedad.id} className="notification-item">
                      <span className="notification-icon"><Wrench size={15} /></span>
                      <div>
                        <strong>{novedad.titulo}</strong>
                        <span>{novedad.codigo} · {novedad.detalle}</span>
                        <small>{formatoFecha(novedad.fecha)}</small>
                      </div>
                    </article>
                  ))
                )}
              </div>
            )}
            <div className="account-avatar" aria-hidden="true">
              {(perfil.nombre || perfil.email || 'C').slice(0, 1).toUpperCase()}
            </div>
            <div className="account-copy">
              <strong>{perfil.nombre || perfil.email}</strong>
              <span>Cliente</span>
            </div>
            <button className="button button-quiet" onClick={() => supabase.auth.signOut()} type="button">
              <LogOut size={17} />
              <span>Cerrar sesión</span>
            </button>
          </div>
        </div>
      </header>

      <main className="dashboard client-dashboard">
        <section className="welcome-row">
          <div>
            <p className="eyebrow">MI REPARACIÓN</p>
            <h1>Hola, {perfil.nombre?.split(' ')[0] || 'cliente'}</h1>
            <p className="welcome-description">Seguimiento completo del estado de tu motor.</p>
          </div>
          <div className="welcome-mark" aria-hidden="true"><Wrench size={24} /></div>
        </section>

        <section className="client-request-section">
          <SolicitudClienteForm
            perfil={perfil}
            onSolicitudCreada={handleSolicitudCreada}
          />
        </section>

        {cargando ? (
          <div className="table-state">Cargando tus órdenes...</div>
        ) : error ? (
          <div className="message message-error" role="alert">No se pudieron cargar tus órdenes: {error}</div>
        ) : ordenes.length === 0 ? (
          <section className="panel client-empty">
            <ClipboardCheck size={34} />
            <h2>Todavía no tenés órdenes registradas</h2>
            <p>Cuando el taller registre tu motor, podrás ver aquí cada avance y las novedades.</p>
          </section>
        ) : (
          <>
            {ordenes.length > 1 && (
              <section className="client-order-selector" aria-label="Tus órdenes">
                {ordenes.map((orden) => {
                  const codigo = orden.codigo_seguimiento || `#${orden.id.slice(0, 8)}`;
                  return (
                    <button
                      type="button"
                      key={orden.id}
                      className={orden.id === ordenActiva?.id ? 'is-active' : ''}
                      onClick={() => {
                        setFotos([]);
                        setOrdenActivaId(orden.id);
                      }}
                    >
                      <span>{codigo}</span>
                      <strong>{orden.vehiculo_motor || orden.motor_marca_modelo || 'Motor'}</strong>
                    </button>
                  );
                })}
              </section>
            )}

            <section className="client-hero-grid">
              <article className="panel client-status-card">
                <div className="client-status-heading">
                  <div>
                    <p className="eyebrow">ORDEN ACTIVA</p>
                    <h2>{ordenActiva.codigo_seguimiento || `#${ordenActiva.id.slice(0, 8)}`}</h2>
                  </div>
                  <span className={`status-pill status-${ordenActiva.estado}`}>
                    {estadoActual.label}
                  </span>
                </div>
                <div className="client-engine">
                  <span className="client-engine-icon"><Wrench size={22} /></span>
                  <div>
                    <strong>{ordenActiva.vehiculo_motor || ordenActiva.motor_marca_modelo || 'Motor'}</strong>
                    <span>{ordenActiva.patente_o_serie || 'Sin patente o serie registrada'}</span>
                  </div>
                </div>
                <div className="client-status-copy">
                  <CheckCircle2 size={18} />
                  <div>
                    <strong>{estadoActual.label}</strong>
                    <span>{estadoActual.descripcion}</span>
                  </div>
                </div>
              </article>

              <article className="panel client-detail-card">
                <p className="eyebrow">DETALLE DEL TRABAJO</p>
                <h2>Datos de la reparación</h2>
                <dl>
                  <div>
                    <dt>Ingreso</dt>
                    <dd>{formatoFecha(ordenActiva.fecha_ingreso)}</dd>
                  </div>
                  <div>
                    <dt>Entrega estimada</dt>
                    <dd>{formatoFecha(ordenActiva.fecha_entrega_estimada)}</dd>
                  </div>
                  <div>
                    <dt>Presupuesto</dt>
                    <dd>{ordenActiva.presupuesto_estimado != null ? `$ ${ordenActiva.presupuesto_estimado}` : 'A confirmar'}</dd>
                  </div>
                </dl>
              </article>
            </section>

            <section className="panel timeline-panel">
              <div className="panel-heading">
                <div>
                  <p className="eyebrow">SEGUIMIENTO</p>
                  <h2>Avance de la reparación</h2>
                </div>
                <span className="timeline-progress">{Math.max(indiceEstado + 1, 1)} de {ESTADOS.length} etapas</span>
              </div>
              <div className="repair-timeline">
                {ESTADOS.map((estado, indice) => {
                  const completado = indice < indiceEstado;
                  const actual = indice === indiceEstado;
                  return (
                    <div className={`timeline-step${completado ? ' is-complete' : ''}${actual ? ' is-current' : ''}`} key={estado.value}>
                      <div className="timeline-node">
                        {completado ? <CheckCircle2 size={15} /> : actual ? <Wrench size={15} /> : <span>{indice + 1}</span>}
                      </div>
                      <strong>{estado.label}</strong>
                      <span>{estado.descripcion}</span>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="client-bottom-grid">
              <article className="panel work-description">
                <div className="panel-heading">
                  <div>
                    <p className="eyebrow">INFORMACIÓN</p>
                    <h2>Trabajo solicitado</h2>
                  </div>
                </div>
                <p>{ordenActiva.trabajo_solicitado || 'El taller todavía no agregó el detalle del trabajo.'}</p>
                {ordenActiva.observaciones && (
                  <div className="work-observation">
                    <strong>Observaciones del taller</strong>
                    <span>{ordenActiva.observaciones}</span>
                  </div>
                )}
              </article>

              <article className="panel photo-preview-panel">
                <div className="panel-heading">
                  <div>
                    <p className="eyebrow">REGISTRO VISUAL</p>
                    <h2>Fotos del trabajo</h2>
                  </div>
                  <Camera size={19} />
                </div>
                {fotos.length === 0 ? (
                  <div className="client-photos-empty">
                    <Camera size={22} />
                    <span>El taller todavía no agregó fotos.</span>
                  </div>
                ) : (
                  <div className="client-photo-grid">
                    {fotos.slice(0, 4).map((foto) => (
                      <a key={foto.id} href={foto.url || undefined} target="_blank" rel="noreferrer">
                        {foto.url ? <img src={foto.url} alt={`${foto.tipo} del motor`} /> : <span>Sin vista previa</span>}
                      </a>
                    ))}
                  </div>
                )}
              </article>
            </section>
          </>
        )}

        <footer className="dashboard-footer">
          <span>Paci e Hijos · Rectificadora de motores</span>
          <span><MapPin size={13} /> Portal de seguimiento</span>
        </footer>
      </main>
    </div>
  );
}
