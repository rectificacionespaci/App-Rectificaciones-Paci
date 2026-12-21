import { useEffect, useState } from 'react';
import { PlusCircle, Wrench, CheckCircle2, AlertCircle } from 'lucide-react';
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

export default function NuevaOrdenForm({ onOrdenCreada }) {
  const [form, setForm] = useState(ESTADO_INICIAL);
  const [busquedaCliente, setBusquedaCliente] = useState('');
  const [clienteSeleccionado, setClienteSeleccionado] = useState(null);
  const [clientesEncontrados, setClientesEncontrados] = useState([]);
  const [buscandoClientes, setBuscandoClientes] = useState(false);
  const [errorClientes, setErrorClientes] = useState(null);
  const [guardando, setGuardando] = useState(false);
  const [mensaje, setMensaje] = useState(null);

  useEffect(() => {
    const termino = busquedaCliente.trim();
    if (termino.length < 2 || clienteSeleccionado) return undefined;

    let vigente = true;
    const timer = setTimeout(async () => {
      setBuscandoClientes(true);
      setErrorClientes(null);
      const patron = `%${termino}%`;
      const columnas = 'id,nombre,email,telefono';
      const resultados = await Promise.all([
        supabase.from('usuarios').select(columnas).eq('rol', 'cliente').ilike('nombre', patron).limit(10),
        supabase.from('usuarios').select(columnas).eq('rol', 'cliente').ilike('email', patron).limit(10),
        supabase.from('usuarios').select(columnas).eq('rol', 'cliente').ilike('telefono', patron).limit(10),
      ]);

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

  const handleSubmit = async (e) => {
    e.preventDefault();
    setMensaje(null);

    if (!clienteSeleccionado || !form.motor_marca_modelo.trim()) {
      setMensaje({
        tipo: 'error',
        texto: 'Busca y selecciona un cliente registrado, e indica el motor.',
      });
      return;
    }

    setGuardando(true);

    const motorTexto = form.motor_marca_modelo.trim();

    const payload = {
      cliente_id: clienteSeleccionado.id,
      vehiculo_motor: motorTexto,
      motor_marca_modelo: motorTexto,
      cliente_nombre: clienteSeleccionado.nombre,
      cliente_telefono: clienteSeleccionado.telefono || null,
      patente_o_serie: form.patente_o_serie.trim() || null,
      trabajo_solicitado: form.trabajo_solicitado.trim() || null,
      estado: form.estado || 'ingresado',
      presupuesto_estimado:
        form.presupuesto_estimado === '' ? null : Number(form.presupuesto_estimado),
      observaciones: form.observaciones.trim() || null,
    };

    const { data, error } = await supabase
      .from('ordenes_trabajo')
      .insert([payload])
      .select()
      .single();

    setGuardando(false);

    if (error) {
      console.error('Error al crear orden:', error);
      setMensaje({
        tipo: 'error',
        texto: `No se pudo guardar la orden: ${error.message}`,
      });
      return;
    }

    setForm(ESTADO_INICIAL);
    setBusquedaCliente('');
    setClienteSeleccionado(null);
    setMensaje({
      tipo: 'ok',
      texto: `Orden #${data.codigo_seguimiento || data.id || ''} guardada para ${data.cliente_nombre}.`,
    });

    if (typeof onOrdenCreada === 'function') {
      onOrdenCreada(data);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="order-form"
    >
      <div className="form-heading">
        <span className="form-heading-icon">
          <Wrench size={19} />
        </span>
        <div>
          <p className="eyebrow">REGISTRO</p>
          <h2>Nueva orden de trabajo</h2>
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
        <div className="form-field">
          <label className="form-label" htmlFor="buscar-cliente">
            Buscar cliente registrado *
          </label>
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
            placeholder="Nombre, correo o teléfono"
            autoComplete="off"
            className="form-control"
          />
          {clienteSeleccionado ? (
            <div className="selected-customer">
              <strong>{clienteSeleccionado.nombre || 'Cliente'}</strong>
              <span>{clienteSeleccionado.email}{clienteSeleccionado.telefono ? ` · ${clienteSeleccionado.telefono}` : ''}</span>
              <button
                type="button"
                onClick={() => {
                  setClienteSeleccionado(null);
                  setBusquedaCliente('');
                }}
              >
                Cambiar
              </button>
            </div>
          ) : (
            <>
              <span className="customer-search-hint">
                El cliente debe tener una cuenta registrada para ver el seguimiento.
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
                        setBusquedaCliente(cliente.nombre || cliente.email || '');
                      }}
                    >
                      <strong>{cliente.nombre || 'Sin nombre'}</strong>
                      <span>{cliente.email}{cliente.telefono ? ` · ${cliente.telefono}` : ''}</span>
                    </button>
                  )) : (
                    <span className="customer-search-hint">
                      No encontramos ese cliente. Debe registrarse primero con su correo.
                    </span>
                  )}
                </div>
              )}
            </>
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

        <div className="form-field">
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
        </div>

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
        <button
          type="submit"
          disabled={guardando}
          className="button button-primary"
        >
          <PlusCircle size={17} />
          {guardando ? 'Guardando...' : 'Crear orden'}
        </button>
      </div>
    </form>
  );
}