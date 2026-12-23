import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Pencil,
  PlusCircle,
  Save,
  UserPlus,
  Wrench,
} from 'lucide-react';
import { supabase } from '../lib/supabase';

const ESTADOS_ORDEN = [
  { value: 'ingresado', label: 'Ingresado' },
  { value: 'desarme_y_diagnostico', label: 'Desarme y Diagnóstico' },
  { value: 'esperando_aprobacion', label: 'Esperando Aprobación' },
  { value: 'en_rectificacion', label: 'En Rectificación' },
  { value: 'control_calidad', label: 'Control de Calidad' },
  { value: 'listo_para_retirar', label: 'Listo para Retirar' },
  { value: 'entregado', label: 'Entregado' },
];

const ESTADO_INICIAL = {
  motor_marca_modelo: '',
  patente_o_serie: '',
  trabajo_solicitado: '',
  estado: 'ingresado',
  presupuesto_estimado: '',
  observaciones: '',
};

const CLIENTE_INICIAL = {
  tipo_cliente: '',
  nombre: '',
  apellido: '',
  dni: '',
  email: '',
  telefono: '',
  direccion: '',
  razon_social: '',
  cuit: '',
  representante: '',
  usuario_id: '',
};

const nombreCliente = (cliente) =>
  cliente?.tipo_cliente === 'empresa'
    ? cliente.razon_social
    : [cliente?.nombre, cliente?.apellido].filter(Boolean).join(' ') ||
      cliente?.nombre ||
      'Cliente';

const normalizarEmail = (email) => (email || '').trim().toLowerCase();

const formDesdeCliente = (cliente) => ({
  ...CLIENTE_INICIAL,
  ...cliente,
  usuario_id: cliente?.usuario_id || '',
});

const documentoCliente = (cliente) =>
  cliente?.tipo_cliente === 'empresa'
    ? cliente.cuit && `CUIT ${cliente.cuit}`
    : cliente?.dni && `DNI ${cliente.dni}`;

const clienteCompleto = (cliente) => {
  if (cliente?.tipo_cliente === 'empresa') {
    return Boolean(
      cliente.razon_social?.trim() &&
        cliente.cuit?.trim() &&
        cliente.direccion?.trim() &&
        cliente.representante?.trim(),
    );
  }
  if (cliente?.tipo_cliente === 'particular') {
    return Boolean(
      cliente.nombre?.trim() &&
        cliente.apellido?.trim() &&
        cliente.dni?.trim() &&
        cliente.email?.trim() &&
        cliente.telefono?.trim() &&
        cliente.direccion?.trim(),
    );
  }
  return false;
};

const formDesdeOrden = (orden) =>
  orden
    ? {
        motor_marca_modelo:
          orden.motor_marca_modelo || orden.vehiculo_motor || '',
        patente_o_serie: orden.patente_o_serie || '',
        trabajo_solicitado: orden.trabajo_solicitado || '',
        estado: orden.estado || 'ingresado',
        presupuesto_estimado: orden.presupuesto_estimado ?? '',
        observaciones: orden.observaciones || '',
      }
    : ESTADO_INICIAL;

export default function NuevaOrdenForm({
  ordenEditar,
  clienteParaEditar,
  onOrdenCreada,
  onOrdenActualizada,
  onClienteActualizado,
  onCancelarEdicionCliente,
  onCancelarEdicion,
}) {
  const [form, setForm] = useState(() => formDesdeOrden(ordenEditar));
  const [busquedaCliente, setBusquedaCliente] = useState(() =>
    clienteParaEditar
      ? nombreCliente(clienteParaEditar)
      : ordenEditar?.cliente_ficha
        ? nombreCliente(ordenEditar.cliente_ficha)
        : '',
  );
  const [clienteSeleccionado, setClienteSeleccionado] = useState(
    () => clienteParaEditar || ordenEditar?.cliente_ficha || null,
  );
  const [clientesEncontrados, setClientesEncontrados] = useState([]);
  const [cuentasCliente, setCuentasCliente] = useState([]);
  const [usuariosVinculados, setUsuariosVinculados] = useState([]);
  const [clienteForm, setClienteForm] = useState(() =>
    clienteParaEditar ? formDesdeCliente(clienteParaEditar) : CLIENTE_INICIAL,
  );
  const [clienteEditandoId, setClienteEditandoId] = useState(
    () => clienteParaEditar?.id || null,
  );
  const [mostrarFormularioCliente, setMostrarFormularioCliente] = useState(
    () => Boolean(clienteParaEditar),
  );
  const [buscandoClientes, setBuscandoClientes] = useState(false);
  const [guardandoCliente, setGuardandoCliente] = useState(false);
  const [errorClientes, setErrorClientes] = useState(null);
  const [errorCuentasCliente, setErrorCuentasCliente] = useState(null);
  const [guardando, setGuardando] = useState(false);
  const [mensaje, setMensaje] = useState(null);
  const clienteEnEdicion = Boolean(clienteParaEditar || clienteEditandoId);

  useEffect(() => {
    let vigente = true;
    const cargarCuentas = async () => {
      const [cuentas, fichas] = await Promise.all([
        supabase
          .from('usuarios')
          .select('id, nombre, email, telefono')
          .eq('rol', 'cliente')
          .order('nombre'),
        supabase
          .from('clientes_taller')
          .select('usuario_id')
          .not('usuario_id', 'is', null),
      ]);

      if (!vigente) return;
      if (cuentas.error || fichas.error) {
        const error = cuentas.error || fichas.error;
        console.error('Error cargando cuentas de clientes:', error);
        setErrorCuentasCliente(error.message);
        return;
      }

      setErrorCuentasCliente(null);
      setCuentasCliente(cuentas.data || []);
      setUsuariosVinculados(
        (fichas.data || []).map((ficha) => ficha.usuario_id).filter(Boolean),
      );
    };

    cargarCuentas();

    return () => {
      vigente = false;
    };
  }, []);

  useEffect(() => {
    const termino = busquedaCliente.trim();
    if (termino.length < 2 || clienteSeleccionado) return undefined;

    let vigente = true;
    const timer = setTimeout(async () => {
      setBuscandoClientes(true);
      setErrorClientes(null);
      const patron = `%${termino}%`;
      const resultados = await Promise.all(
        [
          'nombre',
          'apellido',
          'dni',
          'email',
          'telefono',
          'razon_social',
          'cuit',
          'representante',
          'direccion',
        ].map((columna) =>
          supabase
            .from('clientes_taller')
            .select('*')
            .ilike(columna, patron)
            .limit(10),
        ),
      );

      if (!vigente) return;
      const error = resultados.find((resultado) => resultado.error)?.error;
      if (error) {
        setClientesEncontrados([]);
        setErrorClientes(error.message);
      } else {
        const unicos = new Map();
        resultados.forEach(({ data }) => {
          (data || []).forEach((cliente) => unicos.set(cliente.id, cliente));
        });
        setClientesEncontrados(Array.from(unicos.values()).slice(0, 10));
      }
      setBuscandoClientes(false);
    }, 250);

    return () => {
      vigente = false;
      clearTimeout(timer);
    };
  }, [busquedaCliente, clienteSeleccionado]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleClienteChange = (e) => {
    const { name, value } = e.target;
    setClienteForm((prev) => {
      if (name !== 'usuario_id') return { ...prev, [name]: value };
      const cuenta = cuentasCliente.find((item) => item.id === value);
      return {
        ...prev,
        usuario_id: value,
        ...(prev.tipo_cliente === 'particular' && cuenta?.email
          ? { email: cuenta.email }
          : {}),
      };
    });
  };

  const abrirEdicionCliente = () => {
    if (!clienteSeleccionado) return;
    setClienteEditandoId(clienteSeleccionado.id);
    setClienteForm(formDesdeCliente(clienteSeleccionado));
    setMostrarFormularioCliente(true);
    setMensaje(null);
  };

  const guardarCliente = async (e) => {
    e.preventDefault();
    if (guardandoCliente) return;

    const esEmpresa = clienteForm.tipo_cliente === 'empresa';
    const cuentaSeleccionada = cuentasCliente.find(
      (cuenta) => cuenta.id === clienteForm.usuario_id,
    );
    const emailPropuesto = esEmpresa
      ? cuentaSeleccionada?.email || ''
      : clienteForm.email;
    const emailActual = clienteEditandoId ? clienteSeleccionado?.email || '' : '';
    if (
      !esEmpresa &&
      cuentaSeleccionada &&
      normalizarEmail(cuentaSeleccionada.email) !== normalizarEmail(clienteForm.email)
    ) {
      setMensaje({
        tipo: 'error',
        texto: 'Para vincular esta ficha particular, el correo debe coincidir con el de la cuenta del portal.',
      });
      return;
    }

    setGuardandoCliente(true);
    setMensaje(null);
    if (
      emailPropuesto &&
      normalizarEmail(emailPropuesto) !== normalizarEmail(emailActual)
    ) {
      const patron = emailPropuesto.trim().replace(/[\\%_]/g, '\\$&');
      let consultaFicha = supabase
        .from('clientes_taller')
        .select('id')
        .ilike('email', patron)
        .limit(1);
      if (clienteEditandoId) {
        consultaFicha = consultaFicha.neq('id', clienteEditandoId);
      }

      const cuentaYaVinculada =
        cuentaSeleccionada &&
        normalizarEmail(cuentaSeleccionada.email) === normalizarEmail(emailPropuesto);
      const [fichasCoincidentes, cuentasCoincidentes] = await Promise.all([
        consultaFicha,
        cuentaYaVinculada
          ? Promise.resolve({ data: [], error: null })
          : supabase
              .from('usuarios')
              .select('id')
              .eq('rol', 'cliente')
              .ilike('email', patron)
              .limit(1),
      ]);

      const errorDuplicados = fichasCoincidentes.error || cuentasCoincidentes.error;
      if (errorDuplicados) {
        console.error('Error verificando correo duplicado:', errorDuplicados);
        setGuardandoCliente(false);
        setMensaje({
          tipo: 'error',
          texto: `No se pudo verificar si el correo ya existe: ${errorDuplicados.message}`,
        });
        return;
      }

      if (fichasCoincidentes.data?.length || cuentasCoincidentes.data?.length) {
        setGuardandoCliente(false);
        setMensaje({
          tipo: 'error',
          texto: 'Ya existe un cliente con ese correo. Busca y selecciona su ficha en lugar de crear otra.',
        });
        return;
      }
    }

    const payload = {
      tipo_cliente: clienteForm.tipo_cliente,
      usuario_id: clienteForm.usuario_id || null,
      nombre: esEmpresa ? null : clienteForm.nombre.trim(),
      apellido: esEmpresa ? null : clienteForm.apellido.trim(),
      dni: esEmpresa ? null : clienteForm.dni.trim(),
      email: emailPropuesto ? emailPropuesto.trim().toLowerCase() : null,
      telefono: esEmpresa ? null : clienteForm.telefono.trim(),
      direccion: clienteForm.direccion.trim(),
      razon_social: esEmpresa ? clienteForm.razon_social.trim() : null,
      cuit: esEmpresa ? clienteForm.cuit.trim() : null,
      representante: esEmpresa ? clienteForm.representante.trim() : null,
      updated_at: new Date().toISOString(),
    };

    const query = clienteEditandoId
      ? supabase
          .from('clientes_taller')
          .update(payload)
          .eq('id', clienteEditandoId)
      : supabase.from('clientes_taller').insert(payload);
    const { data, error } = await query.select('*').single();

    setGuardandoCliente(false);
    if (error) {
      console.error('Error guardando ficha del cliente:', error);
      setMensaje({
        tipo: 'error',
        texto:
          error.code === '23505'
            ? 'Ya existe una ficha de cliente con ese correo.'
            : `No se pudo guardar la ficha del cliente: ${error.message}`,
      });
      return;
    }

    setClienteSeleccionado(data);
    setBusquedaCliente(nombreCliente(data));
    setUsuariosVinculados((actuales) => {
      const nuevos = new Set(actuales);
      if (clienteEditandoId && clienteSeleccionado?.usuario_id) {
        nuevos.delete(clienteSeleccionado.usuario_id);
      }
      if (data.usuario_id) nuevos.add(data.usuario_id);
      return [...nuevos];
    });
    setClienteEditandoId(null);
    setMostrarFormularioCliente(false);
    setMensaje({
      tipo: 'ok',
      texto: 'Ficha del cliente guardada.',
    });
    if (clienteEnEdicion && typeof onClienteActualizado === 'function') {
      onClienteActualizado(data);
    }
  };

  const cancelarEdicionCliente = () => {
    setMostrarFormularioCliente(false);
    setClienteEditandoId(null);
    setClienteForm(CLIENTE_INICIAL);
    if (typeof onCancelarEdicionCliente === 'function') {
      onCancelarEdicionCliente();
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setMensaje(null);

    if (!clienteCompleto(clienteSeleccionado) || !form.motor_marca_modelo.trim()) {
      setMensaje({
        tipo: 'error',
        texto: 'Completa los datos del cliente e indica el motor.',
      });
      return;
    }

    setGuardando(true);

    const motorTexto = form.motor_marca_modelo.trim();
    const nombre = nombreCliente(clienteSeleccionado);
    const payload = {
      cliente_ficha_id: clienteSeleccionado.id,
      cliente_id: clienteSeleccionado.usuario_id || null,
      vehiculo_motor: motorTexto,
      motor_marca_modelo: motorTexto,
      cliente_nombre: nombre,
      cliente_telefono: clienteSeleccionado.telefono || null,
      patente_o_serie: form.patente_o_serie.trim() || null,
      trabajo_solicitado: form.trabajo_solicitado.trim() || null,
      estado: ordenEditar?.estado || form.estado || 'ingresado',
      presupuesto_estimado:
        form.presupuesto_estimado === '' ? null : Number(form.presupuesto_estimado),
      observaciones: form.observaciones.trim() || null,
    };

    const query = ordenEditar
      ? supabase
          .from('ordenes_trabajo')
          .update(payload)
          .eq('id', ordenEditar.id)
      : supabase.from('ordenes_trabajo').insert(payload);
    const { data, error } = await query.select('*').single();

    setGuardando(false);

    if (error) {
      console.error(
        ordenEditar ? 'Error al actualizar orden:' : 'Error al crear orden:',
        error,
      );
      setMensaje({
        tipo: 'error',
        texto: `No se pudo ${ordenEditar ? 'actualizar' : 'guardar'} la orden: ${error.message}`,
      });
      return;
    }

    setMensaje({
      tipo: 'ok',
      texto: ordenEditar
        ? `Orden #${data.codigo_seguimiento || data.id || ''} actualizada.`
        : `Orden #${data.codigo_seguimiento || data.id || ''} guardada para ${data.cliente_nombre}.`,
    });

    if (ordenEditar && typeof onOrdenActualizada === 'function') {
      onOrdenActualizada(data);
    } else if (typeof onOrdenCreada === 'function') {
      onOrdenCreada(data);
    }

    if (ordenEditar && typeof onCancelarEdicion === 'function') {
      onCancelarEdicion();
    } else {
      setForm(ESTADO_INICIAL);
      setBusquedaCliente('');
      setClienteSeleccionado(null);
    }
  };

  const abrirNuevoCliente = () => {
    setClienteEditandoId(null);
    setClienteForm(CLIENTE_INICIAL);
    setMostrarFormularioCliente(true);
    setMensaje(null);
  };

  const formularioCliente = mostrarFormularioCliente ? (
    <form className="client-editor panel" onSubmit={guardarCliente}>
      <div className="form-heading">
        <span className="form-heading-icon">
          {clienteEnEdicion ? <Pencil size={18} /> : <UserPlus size={18} />}
        </span>
        <div>
          <p className="eyebrow">FICHA DEL CLIENTE</p>
          <h2>{clienteEnEdicion ? 'Editar cliente' : 'Registrar cliente'}</h2>
        </div>
      </div>

      <div className="form-grid">
        <div className="form-field">
          <label className="form-label" htmlFor="tipo-cliente">Tipo de cliente *</label>
          <select
            className="form-control"
            id="tipo-cliente"
            name="tipo_cliente"
            onChange={handleClienteChange}
            required
            value={clienteForm.tipo_cliente || ''}
          >
            <option value="" disabled>Seleccionar tipo</option>
            <option value="particular">Particular</option>
            <option value="empresa">Empresa</option>
          </select>
        </div>

        {clienteForm.tipo_cliente === 'particular' ? (
          <>
            <div className="form-field">
              <label className="form-label" htmlFor="cliente-nombre">Nombre *</label>
              <input className="form-control" id="cliente-nombre" name="nombre" onChange={handleClienteChange} required value={clienteForm.nombre} />
            </div>
            <div className="form-field">
              <label className="form-label" htmlFor="cliente-apellido">Apellido *</label>
              <input className="form-control" id="cliente-apellido" name="apellido" onChange={handleClienteChange} required value={clienteForm.apellido} />
            </div>
            <div className="form-field">
              <label className="form-label" htmlFor="cliente-dni">DNI *</label>
              <input className="form-control" id="cliente-dni" name="dni" onChange={handleClienteChange} required value={clienteForm.dni} />
            </div>
            <div className="form-field">
              <label className="form-label" htmlFor="cliente-email">Correo *</label>
              <input className="form-control" id="cliente-email" name="email" onChange={handleClienteChange} required type="email" value={clienteForm.email} />
            </div>
            <div className="form-field">
              <label className="form-label" htmlFor="cliente-telefono">Teléfono *</label>
              <input className="form-control" id="cliente-telefono" name="telefono" onChange={handleClienteChange} required value={clienteForm.telefono} />
            </div>
          </>
        ) : clienteForm.tipo_cliente === 'empresa' ? (
          <>
            <div className="form-field">
              <label className="form-label" htmlFor="cliente-razon-social">Razón social *</label>
              <input className="form-control" id="cliente-razon-social" name="razon_social" onChange={handleClienteChange} required value={clienteForm.razon_social} />
            </div>
            <div className="form-field">
              <label className="form-label" htmlFor="cliente-cuit">CUIT *</label>
              <input className="form-control" id="cliente-cuit" name="cuit" onChange={handleClienteChange} required value={clienteForm.cuit} />
            </div>
            <div className="form-field">
              <label className="form-label" htmlFor="cliente-representante">Nombre del representante *</label>
              <input className="form-control" id="cliente-representante" name="representante" onChange={handleClienteChange} required value={clienteForm.representante} />
            </div>
          </>
        ) : null}

        {clienteForm.tipo_cliente && (
          <>
            <div className="form-field">
              <label className="form-label" htmlFor="cliente-direccion">Dirección *</label>
              <input className="form-control" id="cliente-direccion" name="direccion" onChange={handleClienteChange} required value={clienteForm.direccion} />
            </div>
            <div className="form-field">
              <label className="form-label" htmlFor="cliente-cuenta">Cuenta del portal (opcional)</label>
              <select
                className="form-control"
                id="cliente-cuenta"
                name="usuario_id"
                onChange={handleClienteChange}
                value={clienteForm.usuario_id || ''}
              >
                <option value="">Solo ficha interna</option>
                {cuentasCliente
                  .filter(
                    (cuenta) =>
                      !usuariosVinculados.includes(cuenta.id) ||
                      cuenta.id === clienteForm.usuario_id,
                  )
                  .map((cuenta) => (
                    <option key={cuenta.id} value={cuenta.id}>
                      {cuenta.nombre || cuenta.email}
                      {cuenta.nombre && cuenta.email ? ` (${cuenta.email})` : ''}
                    </option>
                  ))}
              </select>
              {errorCuentasCliente && (
                <span className="customer-search-error" role="alert">
                  No se pudieron cargar las cuentas del portal: {errorCuentasCliente}
                  Puedes guardar la ficha como cliente interno.
                </span>
              )}
            </div>
          </>
        )}
      </div>

      <div className="module-form-actions">
        <button className="button button-quiet" onClick={cancelarEdicionCliente} type="button">
          Cancelar
        </button>
        <button className="button button-primary" disabled={guardandoCliente || !clienteForm.tipo_cliente} type="submit">
          <Save size={16} />
          <span>{guardandoCliente ? 'Guardando...' : 'Guardar ficha'}</span>
        </button>
      </div>
    </form>
  ) : null;

  return (
    <section className="order-workspace">
    {formularioCliente}
    <form onSubmit={handleSubmit} className="order-form">
      <div className="form-heading">
        <span className="form-heading-icon">
          <Wrench size={19} />
        </span>
        <div>
          <p className="eyebrow">{ordenEditar ? 'EDICIÓN' : 'REGISTRO'}</p>
          <h2>
            {ordenEditar
              ? `Editar orden ${ordenEditar.codigo_seguimiento || `#${ordenEditar.id.slice(0, 8)}`}`
              : 'Nueva orden de trabajo'}
          </h2>
        </div>
      </div>

      {mensaje && (
        <div
          className={`message ${mensaje.tipo === 'ok' ? 'message-success' : 'message-error'}`}
          role={mensaje.tipo === 'error' ? 'alert' : 'status'}
        >
          {mensaje.tipo === 'ok' ? (
            <CheckCircle2 size={17} />
          ) : (
            <AlertCircle size={17} />
          )}
          <span>{mensaje.texto}</span>
        </div>
      )}

      <div className="form-grid">
        <div className="form-field customer-picker">
          <label className="form-label" htmlFor="buscar-cliente">Cliente *</label>
          <input
            id="buscar-cliente"
            type="search"
            value={busquedaCliente}
            onChange={(e) => {
              setBusquedaCliente(e.target.value);
              setClienteSeleccionado(null);
              setBuscandoClientes(false);
              setClientesEncontrados([]);
              setErrorClientes(null);
            }}
            placeholder="Nombre, DNI/CUIT, correo o teléfono"
            autoComplete="off"
            className="form-control"
          />
          {clienteSeleccionado ? (
            <div className="selected-customer">
              <strong>{nombreCliente(clienteSeleccionado)}</strong>
              <span>
                {[documentoCliente(clienteSeleccionado), clienteSeleccionado.email, clienteSeleccionado.telefono]
                  .filter(Boolean)
                  .join(' · ') || 'Ficha incompleta'}
              </span>
              {clienteSeleccionado.tipo_cliente === 'empresa' && (
                <span>Representante: {clienteSeleccionado.representante || 'Pendiente'}</span>
              )}
              <span>{clienteSeleccionado.direccion || 'Sin dirección registrada'}</span>
              {!clienteCompleto(clienteSeleccionado) && (
                <span className="customer-search-error">
                  Completa los datos obligatorios con “Editar ficha” antes de guardar la orden.
                </span>
              )}
              <div className="customer-selection-actions">
                <button
                  type="button"
                  onClick={() => {
                    setClienteSeleccionado(null);
                    setBusquedaCliente('');
                  }}
                >
                  Cambiar
                </button>
                <button type="button" onClick={abrirEdicionCliente}>
                  Editar ficha
                </button>
              </div>
            </div>
          ) : (
            <>
              <span className="customer-search-hint">
                Puedes seleccionar un cliente con cuenta o registrar una ficha interna.
              </span>
              {buscandoClientes && <span className="customer-search-hint">Buscando clientes...</span>}
              {errorClientes && (
                <span className="customer-search-error" role="alert">
                  No se pudieron buscar clientes: {errorClientes}
                </span>
              )}
              {busquedaCliente.trim().length >= 2 && !buscandoClientes && !errorClientes && (
                <div className="customer-search-results" role="listbox" aria-label="Clientes encontrados">
                  {clientesEncontrados.length > 0 ? clientesEncontrados.map((cliente) => (
                    <button
                      type="button"
                      role="option"
                      aria-selected="false"
                      key={cliente.id}
                      onClick={() => {
                        setClienteSeleccionado(cliente);
                        setBusquedaCliente(nombreCliente(cliente));
                      }}
                    >
                      <strong>{nombreCliente(cliente)}</strong>
                      <span>
                        {[documentoCliente(cliente), cliente.email, cliente.telefono]
                          .filter(Boolean)
                          .join(' · ') || 'Ficha pendiente de completar'}
                      </span>
                    </button>
                  )) : (
                    <span className="customer-search-hint">
                      No encontramos coincidencias.
                    </span>
                  )}
                </div>
              )}
            </>
          )}
          {!mostrarFormularioCliente && (
            <button
              className="button button-quiet customer-create-button"
              onClick={abrirNuevoCliente}
              type="button"
            >
              <UserPlus size={16} />
              <span>Registrar cliente</span>
            </button>
          )}
        </div>

        <div className="form-field">
          <label className="form-label">
            Motor (marca / modelo / cilindrada) *
          </label>
          <input
            type="text"
            name="motor_marca_modelo"
            value={form.motor_marca_modelo}
            onChange={handleChange}
            placeholder="Ej. VW 1.6 8v / Perkins 4"
            required
            className="form-control"
          />
        </div>

        <div className="form-field">
          <label className="form-label">
            Patente o N° de serie
          </label>
          <input
            type="text"
            name="patente_o_serie"
            value={form.patente_o_serie}
            onChange={handleChange}
            placeholder="Ej. AB123CD o serie del block"
            className="form-control"
          />
        </div>

        {!ordenEditar && <div className="form-field">
          <label className="form-label">
            Estado inicial
          </label>
          <select
            name="estado"
            value={form.estado}
            onChange={handleChange}
            className="form-control"
          >
            {ESTADOS_ORDEN.map((est) => (
              <option key={est.value} value={est.value}>
                {est.label}
              </option>
            ))}
          </select>
        </div>}

        <div className="form-field">
          <label className="form-label">
            Presupuesto estimado ($)
          </label>
          <input
            type="number"
            name="presupuesto_estimado"
            value={form.presupuesto_estimado}
            onChange={handleChange}
            min="0"
            step="0.01"
            placeholder="0.00"
            className="form-control"
          />
        </div>
      </div>

      <div className="form-field">
        <label className="form-label">
          Trabajo solicitado
        </label>
        <textarea
          name="trabajo_solicitado"
          value={form.trabajo_solicitado}
          onChange={handleChange}
          rows={2}
          placeholder="Rectificación de cilindros, encamisado, plano de tapa, bruñido..."
          className="form-control form-textarea"
        />
      </div>

      <div className="form-field">
        <label className="form-label">
          Observaciones internas
        </label>
        <textarea
          name="observaciones"
          value={form.observaciones}
          onChange={handleChange}
          rows={2}
          placeholder="Fisuras detectadas, repuestos que trae el cliente, medidas..."
          className="form-control form-textarea"
        />
      </div>

      <div className="form-actions">
        {ordenEditar && (
          <button
            type="button"
            className="button button-quiet"
            onClick={onCancelarEdicion}
          >
            Cancelar edición
          </button>
        )}
        <button
          type="submit"
          disabled={
            guardando ||
            guardandoCliente ||
            mostrarFormularioCliente ||
            !clienteCompleto(clienteSeleccionado)
          }
          className="button button-primary"
        >
          {ordenEditar ? <Save size={17} /> : <PlusCircle size={17} />}
          {guardando
            ? ordenEditar
              ? 'Guardando cambios...'
              : 'Guardando...'
            : ordenEditar
              ? 'Guardar cambios'
              : 'Crear orden'}
        </button>
      </div>
    </form>
    </section>
  );
}