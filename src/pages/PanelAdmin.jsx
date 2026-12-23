import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  ClipboardList,
  LogOut,
  Pencil,
  Plus,
  Search,
  Trash2,
  Users,
  Wrench,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import AdministrarUsuarios from '../components/AdministrarUsuarios';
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

const BUSQUEDA_ORDEN_INICIAL = {
  cliente: '',
  motor: '',
  patente: '',
  trabajo: '',
};

const OPCIONES_RESUMEN = [
  { id: 'ordenes_cargadas', label: 'Órdenes cargadas' },
  { id: 'en_proceso', label: 'En proceso' },
  { id: 'listas_para_retirar', label: 'Listas para retirar' },
];

const esOrdenEnProceso = (orden) =>
  !['entregado', 'listo_para_retirar'].includes(orden.estado);

const nombreClienteOrden = (orden) => {
  const ficha = orden.cliente_ficha;
  if (ficha?.tipo_cliente === 'empresa') return ficha.razon_social || 'Empresa';
  return (
    [ficha?.nombre, ficha?.apellido].filter(Boolean).join(' ') ||
    ficha?.nombre ||
    orden.cliente?.nombre ||
    orden.cliente_nombre ||
    '—'
  );
};

const documentoClienteOrden = (orden) => {
  const ficha = orden.cliente_ficha;
  if (ficha?.tipo_cliente === 'empresa') return ficha.cuit ? `CUIT ${ficha.cuit}` : null;
  return ficha?.dni ? `DNI ${ficha.dni}` : null;
};

export default function PanelAdmin({ perfil, onCerrarSesion }) {
  const [ordenes, setOrdenes] = useState([]);
  const [ordenEditar, setOrdenEditar] = useState(null);
  const [clienteParaEditar, setClienteParaEditar] = useState(null);
  const [clienteEdicionOrdenId, setClienteEdicionOrdenId] = useState(null);
  const [mensajeOrdenActualizada, setMensajeOrdenActualizada] = useState(null);
  const [busquedaOrdenForm, setBusquedaOrdenForm] = useState(BUSQUEDA_ORDEN_INICIAL);
  const [criteriosBusquedaOrden, setCriteriosBusquedaOrden] = useState(BUSQUEDA_ORDEN_INICIAL);
  const [busquedaOrdenActiva, setBusquedaOrdenActiva] = useState(false);
  const [modulos, setModulos] = useState([]);
  const [moduloActivo, setModuloActivo] = useState(null);
  const [modulosCargando, setModulosCargando] = useState(true);
  const [errorModulos, setErrorModulos] = useState(null);
  const [mostrarFormularioModulo, setMostrarFormularioModulo] = useState(false);
  const [nombreModulo, setNombreModulo] = useState('');
  const [guardandoModulo, setGuardandoModulo] = useState(false);
  const [moduloEliminandoId, setModuloEliminandoId] = useState(null);
  const [filtroEstado, setFiltroEstado] = useState('todos');
  const [filtroRapido, setFiltroRapido] = useState(null);
  const [metricasVisibles, setMetricasVisibles] = useState(
    OPCIONES_RESUMEN.map((opcion) => opcion.id),
  );
  const [mostrarConfiguracionResumen, setMostrarConfiguracionResumen] = useState(false);
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState(null);
  const [ordenExpandidaId, setOrdenExpandidaId] = useState(null);
  const ordenesPanelRef = useRef(null);

  useEffect(() => {
    let vigente = true;

    const cargarModulos = async () => {
      const { data, error } = await supabase
        .from('modulos_gestion')
        .select('id, nombre')
        .order('nombre');

      if (!vigente) return;

      if (error) {
        console.error('Error cargando módulos:', error);
        setErrorModulos(error.message);
      } else {
        setModulos(data || []);
        setErrorModulos(null);
      }
      setModulosCargando(false);
    };

    cargarModulos();
    return () => {
      vigente = false;
    };
  }, []);

  const obtenerOrdenes = useCallback(async () => {
    const construirQuery = (conJoin, configurar = (query) => query) => {
      let q = supabase
        .from('ordenes_trabajo')
        .select(
          conJoin
            ? '*, cliente:usuarios!cliente_id(id, nombre, email, telefono), cliente_ficha:clientes_taller(*)'
            : '*',
        )
        .order('fecha_ingreso', { ascending: false });

      if (filtroEstado !== 'todos') {
        q = q.eq('estado', filtroEstado);
      }
      return configurar(q);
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

  const buscarOrdenes = useCallback(async () => {
    const criterios = Object.fromEntries(
      Object.entries(criteriosBusquedaOrden)
        .map(([campo, valor]) => [campo, valor.trim()])
        .filter(([, valor]) => valor),
    );
    if (Object.keys(criterios).length === 0) return obtenerOrdenes();

    const consultarOrdenes = async (configurar) => {
      const construirQuery = (conJoin) => {
        let query = supabase
          .from('ordenes_trabajo')
          .select(
            conJoin
              ? '*, cliente:usuarios!cliente_id(id, nombre, email, telefono), cliente_ficha:clientes_taller(*)'
              : '*',
          )
          .order('fecha_ingreso', { ascending: false });
        if (filtroEstado !== 'todos') query = query.eq('estado', filtroEstado);
        return configurar(query);
      };

      let resultado = await construirQuery(true);
      if (resultado.error) resultado = await construirQuery(false);
      return resultado;
    };

    const busquedas = [];
    if (criterios.cliente) {
      const patron = `%${criterios.cliente}%`;
      const coincidenciasCliente = await Promise.all(
        [
          'nombre',
          'apellido',
          'dni',
          'email',
          'telefono',
          'direccion',
          'razon_social',
          'cuit',
          'representante',
        ].map((columna) =>
          supabase
            .from('clientes_taller')
            .select('id')
            .ilike(columna, patron)
            .limit(100),
        ),
      );
      const errorCliente = coincidenciasCliente.find((resultado) => resultado.error)?.error;
      if (errorCliente) {
        console.error('Error buscando clientes para órdenes:', errorCliente);
        return { data: [], error: errorCliente.message };
      }

      const idsCliente = [...new Set(
        coincidenciasCliente.flatMap(({ data }) => (data || []).map((cliente) => cliente.id)),
      )];
      busquedas.push(
        consultarOrdenes((query) => query.ilike('cliente_nombre', patron)),
      );
      if (idsCliente.length > 0) {
        busquedas.push(
          consultarOrdenes((query) => query.in('cliente_ficha_id', idsCliente)),
        );
      }
    }

    if (criterios.motor) {
      const patron = `%${criterios.motor}%`;
      busquedas.push(
        consultarOrdenes((query) => query.ilike('vehiculo_motor', patron)),
        consultarOrdenes((query) => query.ilike('motor_marca_modelo', patron)),
      );
    }
    if (criterios.patente) {
      const patron = `%${criterios.patente}%`;
      busquedas.push(
        consultarOrdenes((query) => query.ilike('patente_o_serie', patron)),
      );
    }
    if (criterios.trabajo) {
      const patron = `%${criterios.trabajo}%`;
      busquedas.push(
        consultarOrdenes((query) => query.ilike('trabajo_solicitado', patron)),
      );
    }

    const resultados = await Promise.all(busquedas);
    const error = resultados.find((resultado) => resultado.error)?.error;
    if (error) {
      console.error('Error buscando órdenes:', error);
      return { data: [], error: error.message };
    }

    const unicas = new Map();
    resultados.forEach(({ data }) => {
      (data || []).forEach((orden) => unicas.set(orden.id, orden));
    });
    const data = [...unicas.values()].sort(
      (a, b) => new Date(b.fecha_ingreso || 0) - new Date(a.fecha_ingreso || 0),
    );
    return { data, error: null };
  }, [criteriosBusquedaOrden, filtroEstado, obtenerOrdenes]);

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
    (busquedaOrdenActiva ? buscarOrdenes() : obtenerOrdenes()).then((resultado) => {
      if (vigente) aplicarResultadoOrdenes(resultado);
    });

    return () => {
      vigente = false;
    };
  }, [aplicarResultadoOrdenes, buscarOrdenes, busquedaOrdenActiva, obtenerOrdenes]);

  const recargarOrdenes = () => {
    setCargando(true);
    setErrorCarga(null);
    (busquedaOrdenActiva ? buscarOrdenes() : obtenerOrdenes()).then(aplicarResultadoOrdenes);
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

  const volverAlMenuPrincipal = () => {
    setModuloActivo(null);
    setMostrarFormularioModulo(false);
    setNombreModulo('');
  };

  const handleOrdenCreada = (nuevaOrden) => {
    if (!nuevaOrden) return;
    setMensajeOrdenActualizada(null);
    recargarOrdenes();
  };

  const handleClienteActualizado = () => {
    setClienteParaEditar(null);
    setClienteEdicionOrdenId(null);
    recargarOrdenes();
  };

  const handleOrdenActualizada = (orden) => {
    if (!orden) return;
    const codigo = orden.codigo_seguimiento || `#${orden.id.slice(0, 8)}`;
    setMensajeOrdenActualizada(`La orden ${codigo} se actualizó correctamente.`);
    setOrdenEditar(null);
    recargarOrdenes();
  };

  const editarOrden = (orden) => {
    setMensajeOrdenActualizada(null);
    setClienteParaEditar(null);
    setClienteEdicionOrdenId(null);
    setOrdenEditar(orden);
    setOrdenExpandidaId(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const editarCliente = async (orden) => {
    setOrdenEditar(null);
    setClienteParaEditar(null);
    setClienteEdicionOrdenId(null);
    const usuarioId = orden.cliente_id || orden.cliente?.id || null;
    let cuenta = orden.cliente || null;
    let ficha = orden.cliente_ficha || null;

    if (!cuenta && usuarioId) {
      const { data, error } = await supabase
        .from('usuarios')
        .select('id, nombre, email, telefono')
        .eq('id', usuarioId)
        .maybeSingle();
      if (error) {
        console.error('Error cargando la cuenta del cliente:', error);
        window.alert(`No se pudo cargar la cuenta del cliente: ${error.message}`);
        return;
      }
      cuenta = data;
    }

    if (!ficha && usuarioId) {
      const { data, error } = await supabase
        .from('clientes_taller')
        .select('*')
        .eq('usuario_id', usuarioId)
        .maybeSingle();
      if (error) {
        console.error('Error buscando la ficha del cliente:', error);
        window.alert(`No se pudo buscar la ficha del cliente: ${error.message}`);
        return;
      }
      ficha = data;
    }

    const email = (ficha?.email || cuenta?.email || '').trim().toLowerCase();
    if (!ficha && email) {
      const patron = email.replace(/[\\%_]/g, '\\$&');
      const { data, error } = await supabase
        .from('clientes_taller')
        .select('*')
        .ilike('email', patron)
        .maybeSingle();
      if (error) {
        console.error('Error buscando la ficha del cliente por correo:', error);
        window.alert(`No se pudo buscar la ficha del cliente: ${error.message}`);
        return;
      }
      ficha = data;
    }

    if (!ficha) {
      ficha = {
        tipo_cliente: null,
        usuario_id: usuarioId,
        nombre: cuenta?.nombre || orden.cliente_nombre || '',
        email,
        telefono: cuenta?.telefono || orden.cliente_telefono || '',
      };
    } else if (
      !ficha.usuario_id &&
      usuarioId &&
      ficha.email?.toLowerCase() === email.toLowerCase()
    ) {
      ficha = { ...ficha, usuario_id: usuarioId };
    }

    setClienteParaEditar(ficha);
    setClienteEdicionOrdenId(orden.id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const cambiarCriterioBusqueda = (e) => {
    const { name, value } = e.target;
    setBusquedaOrdenForm((actual) => ({ ...actual, [name]: value }));
  };

  const buscarOrdenesSubmit = (e) => {
    e.preventDefault();
    const hayCriterios = Object.values(busquedaOrdenForm).some((valor) => valor.trim());
    setCriteriosBusquedaOrden({ ...busquedaOrdenForm });
    setBusquedaOrdenActiva(hayCriterios);
    setFiltroRapido(null);
    setCargando(true);
    setErrorCarga(null);
  };

  const limpiarBusquedaOrden = () => {
    setBusquedaOrdenForm(BUSQUEDA_ORDEN_INICIAL);
    setCriteriosBusquedaOrden(BUSQUEDA_ORDEN_INICIAL);
    setBusquedaOrdenActiva(false);
    setFiltroRapido(null);
    setCargando(true);
    setErrorCarga(null);
  };

  const cambiarFiltro = (e) => {
    setFiltroRapido(null);
    setCargando(true);
    setErrorCarga(null);
    setFiltroEstado(e.target.value);
  };

  const aplicarFiltroRapido = (filtro) => {
    const necesitaRecargar = filtroEstado !== 'todos' || busquedaOrdenActiva;
    setFiltroEstado('todos');
    setBusquedaOrdenForm(BUSQUEDA_ORDEN_INICIAL);
    setCriteriosBusquedaOrden(BUSQUEDA_ORDEN_INICIAL);
    setBusquedaOrdenActiva(false);
    setFiltroRapido(
      filtro === 'todos' || filtroRapido === filtro ? null : filtro,
    );
    if (necesitaRecargar) {
      setCargando(true);
      setErrorCarga(null);
    }
    window.requestAnimationFrame(() => {
      ordenesPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const alternarMetrica = (id) => {
    setMetricasVisibles((actuales) =>
      actuales.includes(id)
        ? actuales.filter((metrica) => metrica !== id)
        : [...actuales, id],
    );
  };

  const crearModulo = async (e) => {
    e.preventDefault();
    const nombre = nombreModulo.trim();
    if (!nombre || guardandoModulo) return;

    setGuardandoModulo(true);
    setErrorModulos(null);
    const { data, error } = await supabase
      .from('modulos_gestion')
      .insert({ nombre })
      .select('id, nombre')
      .single();

    if (error) {
      console.error('Error creando módulo:', error);
      setErrorModulos(error.message);
    } else {
      setModulos((actuales) =>
        [...actuales, data].sort((a, b) => a.nombre.localeCompare(b.nombre)),
      );
      setNombreModulo('');
      setMostrarFormularioModulo(false);
    }
    setGuardandoModulo(false);
  };

  const eliminarModulo = async (modulo) => {
    const confirmado = window.confirm(
      `¿Eliminar el módulo "${modulo.nombre}"? Esta acción no se puede deshacer.`,
    );
    if (!confirmado || moduloEliminandoId) return;

    setModuloEliminandoId(modulo.id);
    setErrorModulos(null);
    try {
      const { error } = await supabase
        .from('modulos_gestion')
        .delete()
        .eq('id', modulo.id);

      if (error) {
        console.error('Error eliminando módulo:', error);
        setErrorModulos(error.message);
      } else {
        setModulos((actuales) =>
          actuales.filter((actual) => actual.id !== modulo.id),
        );
      }
    } catch (error) {
      console.error('Error eliminando módulo:', error);
      setErrorModulos(
        error instanceof Error ? error.message : 'Error de conexión al eliminar el módulo.',
      );
    } finally {
      setModuloEliminandoId(null);
    }
  };

  const enProceso = ordenes.filter(
    esOrdenEnProceso,
  ).length;
  const listasParaRetirar = ordenes.filter(
    (orden) => orden.estado === 'listo_para_retirar',
  ).length;
  const ordenesVisibles = filtroRapido === 'en_proceso'
    ? ordenes.filter(esOrdenEnProceso)
    : filtroRapido === 'listas_para_retirar'
      ? ordenes.filter((orden) => orden.estado === 'listo_para_retirar')
      : ordenes;
  const metricasResumen = [
    {
      id: 'ordenes_cargadas',
      etiqueta: 'Órdenes cargadas',
      valor: ordenes.length,
      icono: <ClipboardList size={20} />,
      estiloIcono: 'metric-icon-dark',
      filtro: 'todos',
    },
    {
      id: 'en_proceso',
      etiqueta: 'En proceso',
      valor: enProceso,
      icono: <Wrench size={20} />,
      estiloIcono: 'metric-icon-red',
      filtro: 'en_proceso',
    },
    {
      id: 'listas_para_retirar',
      etiqueta: 'Listas para retirar',
      valor: listasParaRetirar,
      icono: <CheckCircle2 size={20} />,
      estiloIcono: 'metric-icon-green',
      filtro: 'listas_para_retirar',
    },
  ];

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
            <button
              className="button button-quiet"
              onClick={volverAlMenuPrincipal}
              type="button"
            >
              <ClipboardList size={17} />
              <span>Menu Principal</span>
            </button>
            <button className="button button-quiet" onClick={cerrarSesion} type="button">
              <LogOut size={17} />
              <span>Cerrar sesión</span>
            </button>
          </div>
        </div>
      </header>

      <main className={`dashboard${moduloActivo === null ? ' dashboard-modules' : ''}`}>
        {moduloActivo === null ? (
          <>
            <section className="welcome-row">
              <div>
                <p className="eyebrow">PANEL DE GESTIÓN</p>
                <h1>Módulos</h1>
                <p className="welcome-description">
                  Selecciona un módulo para continuar con la gestión del taller.
                </p>
              </div>
              <div className="welcome-mark" aria-hidden="true">
                <ClipboardList size={24} />
              </div>
            </section>

            {errorModulos && (
              <div className="message message-error module-error" role="alert">
                No se pudieron cargar o gestionar los módulos: {errorModulos}
                <span>Verifica que se haya aplicado la migración de módulos.</span>
              </div>
            )}

            <section className="modules-grid" aria-label="Módulos de gestión">
              <button
                className="module-card"
                type="button"
                onClick={() => setModuloActivo('ordenes')}
              >
                <span className="module-card-icon module-card-icon-active">
                  <Wrench size={22} />
                </span>
                <span className="module-card-copy">
                  <strong>Órdenes de trabajo</strong>
                  <span>Seguimiento y gestión de los trabajos del taller.</span>
                </span>
                <span className="module-card-status">Disponible</span>
              </button>

              {perfil?.rol === 'admin' && (
                <button
                  className="module-card"
                  onClick={() => setModuloActivo('usuarios')}
                  type="button"
                >
                  <span className="module-card-icon module-card-icon-active">
                    <Users size={22} />
                  </span>
                  <span className="module-card-copy">
                    <strong>Usuarios y roles</strong>
                    <span>Administra el acceso de usuarios registrados.</span>
                  </span>
                  <span className="module-card-status">Disponible</span>
                </button>
              )}

              {modulos.map((modulo) => (
                <article
                  className="module-card"
                  key={modulo.id}
                >
                  <button
                    className="module-card-open"
                    type="button"
                    onClick={() => setModuloActivo(modulo.id)}
                  >
                    <span className="module-card-icon">
                      <ClipboardList size={22} />
                    </span>
                    <span className="module-card-copy">
                      <strong>{modulo.nombre}</strong>
                      <span>Módulo de gestión del taller.</span>
                    </span>
                    <span className="module-card-status module-card-status-pending">
                      En desarrollo
                    </span>
                  </button>
                  {perfil?.rol === 'admin' && (
                    <button
                      aria-label={
                        moduloEliminandoId === modulo.id
                          ? `Eliminando ${modulo.nombre}`
                          : `Eliminar módulo ${modulo.nombre}`
                      }
                      className="module-delete-button"
                      disabled={Boolean(moduloEliminandoId)}
                      onClick={() => eliminarModulo(modulo)}
                      title="Eliminar módulo"
                      type="button"
                    >
                      <Trash2 size={17} />
                    </button>
                  )}
                </article>
              ))}

              {modulosCargando && (
                <div className="module-loading" role="status">
                  Cargando módulos...
                </div>
              )}
            </section>

            {perfil?.rol === 'admin' && (
              <section className="module-create-section">
                {mostrarFormularioModulo ? (
                  <form className="module-create-form" onSubmit={crearModulo}>
                    <div>
                      <p className="eyebrow">ADMINISTRACIÓN</p>
                      <h2>Crear módulo</h2>
                      <p className="panel-description">
                        El módulo quedará disponible para el personal y se indicará que está en desarrollo.
                      </p>
                    </div>
                    <label className="module-name-field">
                      <span className="form-label">Nombre del módulo</span>
                      <input
                        autoFocus
                        className="form-control"
                        maxLength={60}
                        onChange={(e) => setNombreModulo(e.target.value)}
                        placeholder="Ej.: Clientes, Repuestos"
                        required
                        value={nombreModulo}
                      />
                    </label>
                    <div className="module-form-actions">
                      <button
                        className="button button-quiet"
                        onClick={() => {
                          setMostrarFormularioModulo(false);
                          setErrorModulos(null);
                        }}
                        type="button"
                      >
                        Cancelar
                      </button>
                      <button
                        className="button button-primary"
                        disabled={!nombreModulo.trim() || guardandoModulo}
                        type="submit"
                      >
                        <Plus size={16} />
                        <span>{guardandoModulo ? 'Creando...' : 'Crear módulo'}</span>
                      </button>
                    </div>
                  </form>
                ) : (
                  <button
                    className="module-add-button"
                    onClick={() => setMostrarFormularioModulo(true)}
                    type="button"
                  >
                    <Plus size={19} />
                    <span>Crear módulo</span>
                  </button>
                )}
              </section>
            )}

            <footer className="dashboard-footer">
              <span>Paci e Hijos · Rectificadora de motores</span>
              <span>Panel de gestión</span>
            </footer>
          </>
        ) : moduloActivo === 'ordenes' ? (
          <>
        <section className="welcome-row">
          <div>
            <p className="eyebrow">OPERACIONES</p>
            <h1>Órdenes de trabajo</h1>
            <p className="welcome-description">
              Seguimiento y gestión de los trabajos del taller.
            </p>
          </div>
          <div className="summary-settings">
            <button
              aria-controls="summary-settings-panel"
              aria-expanded={mostrarConfiguracionResumen}
              aria-label="Elegir indicadores del resumen"
              className="welcome-mark summary-settings-button"
              onClick={() => setMostrarConfiguracionResumen((actual) => !actual)}
              type="button"
            >
              <Wrench size={24} />
            </button>
            {mostrarConfiguracionResumen && (
              <div
                aria-label="Indicadores del resumen"
                className="summary-settings-panel"
                id="summary-settings-panel"
                role="group"
              >
                <strong>Mostrar en el resumen</strong>
                <p>Elige qué indicadores quieres ver.</p>
                {OPCIONES_RESUMEN.map((opcion) => (
                  <label className="summary-setting-option" key={opcion.id}>
                    <input
                      checked={metricasVisibles.includes(opcion.id)}
                      onChange={() => alternarMetrica(opcion.id)}
                      type="checkbox"
                    />
                    <span>{opcion.label}</span>
                  </label>
                ))}
              </div>
            )}
          </div>
        </section>

        {metricasVisibles.length > 0 && (
          <section className="metrics-grid" aria-label="Resumen de órdenes">
            {metricasResumen
              .filter((metrica) => metricasVisibles.includes(metrica.id))
              .map((metrica) => {
                const activa = metrica.filtro === 'todos'
                  ? filtroRapido === null && filtroEstado === 'todos' && !busquedaOrdenActiva
                  : filtroRapido === metrica.filtro;
                return (
                  <button
                    aria-pressed={activa}
                    className={`metric-card${activa ? ' is-active' : ''}`}
                    key={metrica.id}
                    onClick={() => aplicarFiltroRapido(metrica.filtro)}
                    type="button"
                  >
                    <span className={`metric-icon ${metrica.estiloIcono}`}>
                      {metrica.icono}
                    </span>
                    <div>
                      <span className="metric-label">{metrica.etiqueta}</span>
                      <strong className="metric-value">{metrica.valor}</strong>
                    </div>
                  </button>
                );
              })}
          </section>
        )}

        <section className="workspace-section">
          {mensajeOrdenActualizada && (
            <div className="message message-success order-update-message" role="status">
              <CheckCircle2 size={17} />
              <span>{mensajeOrdenActualizada}</span>
            </div>
          )}
          <NuevaOrdenForm
            key={`${ordenEditar?.id || 'nueva-orden'}-${clienteEdicionOrdenId || 'sin-cliente-edit'}`}
            ordenEditar={ordenEditar}
            clienteParaEditar={clienteParaEditar}
            onOrdenCreada={handleOrdenCreada}
            onOrdenActualizada={handleOrdenActualizada}
            onClienteActualizado={handleClienteActualizado}
            onCancelarEdicionCliente={() => {
              setClienteParaEditar(null);
              setClienteEdicionOrdenId(null);
            }}
            onCancelarEdicion={() => setOrdenEditar(null)}
          />
        </section>

        <section className="panel orders-panel" ref={ordenesPanelRef}>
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

          <form className="order-search-form" onSubmit={buscarOrdenesSubmit}>
            <div className="order-search-fields">
              <label className="form-field">
                <span className="form-label">Cliente</span>
                <input
                  className="form-control"
                  name="cliente"
                  onChange={cambiarCriterioBusqueda}
                  placeholder="Nombre, DNI/CUIT, correo..."
                  value={busquedaOrdenForm.cliente}
                />
              </label>
              <label className="form-field">
                <span className="form-label">Motor</span>
                <input
                  className="form-control"
                  name="motor"
                  onChange={cambiarCriterioBusqueda}
                  placeholder="Marca, modelo o cilindrada"
                  value={busquedaOrdenForm.motor}
                />
              </label>
              <label className="form-field">
                <span className="form-label">Patente</span>
                <input
                  className="form-control"
                  name="patente"
                  onChange={cambiarCriterioBusqueda}
                  placeholder="Patente o número de serie"
                  value={busquedaOrdenForm.patente}
                />
              </label>
              <label className="form-field">
                <span className="form-label">Trabajo realizado</span>
                <input
                  className="form-control"
                  name="trabajo"
                  onChange={cambiarCriterioBusqueda}
                  placeholder="Coincidencia parcial"
                  value={busquedaOrdenForm.trabajo}
                />
              </label>
            </div>
            <div className="order-search-actions">
              <button className="button button-primary" disabled={cargando} type="submit">
                <Search size={16} />
                <span>Buscar orden</span>
              </button>
              <button
                className="button button-quiet"
                disabled={cargando && !busquedaOrdenActiva}
                onClick={limpiarBusquedaOrden}
                type="button"
              >
                Limpiar
              </button>
            </div>
          </form>

          {errorCarga && (
            <div className="message message-error" role="alert">
              No se pudieron cargar las órdenes: {errorCarga}
            </div>
          )}

          {cargando ? (
            <div className="table-state">Cargando órdenes...</div>
          ) : ordenesVisibles.length === 0 ? (
            <div className="table-state table-empty">
              <ClipboardList size={26} />
              <strong>
                {busquedaOrdenActiva
                  ? 'No se encontraron órdenes con esos datos'
                  : filtroRapido === 'en_proceso'
                    ? 'No hay órdenes en proceso'
                    : filtroRapido === 'listas_para_retirar'
                      ? 'No hay órdenes listas para retirar'
                      : 'No hay órdenes para mostrar'}
              </strong>
              <span>Prueba con otros datos o registra un nuevo trabajo.</span>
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
                    <th>Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {ordenesVisibles.map((orden) => {
                    const estaAbierta = ordenExpandidaId === orden.id;
                    const codigo =
                      orden.codigo_seguimiento || `#${orden.id.slice(0, 8)}`;
                    const fichaCliente = orden.cliente_ficha;
                    const nombreCliente = nombreClienteOrden(orden);
                    const documentoCliente = documentoClienteOrden(orden);
                    const contactoCliente = [
                      fichaCliente?.email || orden.cliente?.email,
                      fichaCliente?.telefono || orden.cliente?.telefono || orden.cliente_telefono,
                    ].filter(Boolean).join(' · ');
                    const direccionCliente = fichaCliente?.direccion;

                    return (
                      <Fragment key={orden.id}>
                        <tr className="order-row">
                          <td>
                            <span className="order-code">{codigo}</span>
                          </td>
                          <td>
                            <span className="cell-primary">
                              {nombreCliente}
                            </span>
                            <span
                              className={`client-type-badge${fichaCliente?.tipo_cliente ? ` client-type-${fichaCliente.tipo_cliente}` : ''}`}
                            >
                              {fichaCliente?.tipo_cliente || 'sin clasificar'}
                            </span>
                            <button
                              className="button button-edit client-edit-button"
                              onClick={() => editarCliente(orden)}
                              type="button"
                              aria-label={`${fichaCliente?.tipo_cliente ? 'Editar' : 'Clasificar'} cliente ${nombreCliente}`}
                            >
                              <Pencil size={15} />
                              <span>{fichaCliente?.tipo_cliente ? 'Editar cliente' : 'Clasificar cliente'}</span>
                            </button>
                            <span className="cell-secondary">
                              {documentoCliente || 'DNI/CUIT pendiente'}
                            </span>
                            {fichaCliente?.tipo_cliente === 'empresa' &&
                              fichaCliente.representante && (
                                <span className="cell-secondary">
                                  Representante: {fichaCliente.representante}
                                </span>
                              )}
                            {contactoCliente && (
                              <span className="cell-secondary">{contactoCliente}</span>
                            )}
                            {direccionCliente && (
                              <span className="cell-secondary">{direccionCliente}</span>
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
                          <td className="order-actions">
                            <button
                              className="button button-edit"
                              onClick={() => editarOrden(orden)}
                              type="button"
                              aria-label={`Editar orden ${codigo}`}
                            >
                              <Pencil size={15} />
                              <span>Editar</span>
                            </button>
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
          </>
        ) : moduloActivo === 'usuarios' && perfil?.rol === 'admin' ? (
          <>
            <section className="welcome-row">
              <div>
                <p className="eyebrow">ADMINISTRACIÓN</p>
                <h1>Usuarios y roles</h1>
                <p className="welcome-description">
                  Gestiona los permisos de acceso del personal y los clientes registrados.
                </p>
              </div>
              <button
                className="button button-quiet"
                onClick={volverAlMenuPrincipal}
                type="button"
              >
                <ArrowLeft size={17} />
                <span>Volver a módulos</span>
              </button>
            </section>
            <AdministrarUsuarios usuarioActualId={perfil.id} />
            <footer className="dashboard-footer">
              <span>Paci e Hijos · Rectificadora de motores</span>
              <span>Administración de usuarios</span>
            </footer>
          </>
        ) : (
          <section className="module-placeholder">
            <span className="module-placeholder-icon" aria-hidden="true">
              <Wrench size={26} />
            </span>
            <p className="eyebrow">MÓDULO</p>
            <h1>{modulos.find((modulo) => modulo.id === moduloActivo)?.nombre}</h1>
            <p className="welcome-description">Módulo en desarrollo</p>
            <button
              className="button button-primary"
              onClick={volverAlMenuPrincipal}
              type="button"
            >
              <ArrowLeft size={17} />
              <span>Volver al menú principal</span>
            </button>
          </section>
        )}
      </main>
    </div>
  );
}
