import { useState } from 'react';
import { Camera, ClipboardPlus, ImagePlus } from 'lucide-react';
import { supabase } from '../lib/supabase';

const TAMANO_MAXIMO_FOTO = 10 * 1024 * 1024;

export default function SolicitudClienteForm({ perfil, onSolicitudCreada }) {
  const [motor, setMotor] = useState('');
  const [identificacion, setIdentificacion] = useState('');
  const [detalle, setDetalle] = useState('');
  const [fotos, setFotos] = useState([]);
  const [guardando, setGuardando] = useState(false);
  const [mensaje, setMensaje] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setMensaje(null);

    if (!motor.trim() || !detalle.trim()) {
      setMensaje({ tipo: 'error', texto: 'Indica el motor y describe el trabajo solicitado.' });
      return;
    }

    if (fotos.length !== 2) {
      setMensaje({ tipo: 'error', texto: 'Selecciona exactamente 2 fotos para enviar la solicitud.' });
      return;
    }

    const fotoInvalida = fotos.find(
      (foto) => !foto.type.startsWith('image/') || foto.size > TAMANO_MAXIMO_FOTO,
    );
    if (fotoInvalida) {
      setMensaje({
        tipo: 'error',
        texto: fotoInvalida.size > TAMANO_MAXIMO_FOTO
          ? 'Cada foto debe pesar menos de 10 MB.'
          : 'Los archivos seleccionados deben ser imágenes.',
      });
      return;
    }

    setGuardando(true);
    let ordenCreada = null;
    const pathsSubidos = [];

    try {
      const { data: orden, error: errorOrden } = await supabase
        .from('ordenes_trabajo')
        .insert({
          cliente_id: perfil.id,
          cliente_nombre: perfil.nombre || perfil.email,
          cliente_telefono: perfil.telefono || null,
          vehiculo_motor: motor.trim(),
          motor_marca_modelo: motor.trim(),
          patente_o_serie: identificacion.trim() || null,
          trabajo_solicitado: detalle.trim(),
          estado: 'ingresado',
          presupuesto_estimado: null,
          observaciones: null,
        })
        .select()
        .single();

      if (errorOrden) throw new Error(`No se pudo crear la solicitud: ${errorOrden.message}`);
      ordenCreada = orden;

      const registrosFotos = [];
      for (const foto of fotos) {
        const extension = foto.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
        const path = `${orden.id}/antes/${crypto.randomUUID()}.${extension}`;
        const { error: errorSubida } = await supabase.storage
          .from('ordenes-fotos')
          .upload(path, foto, { cacheControl: '3600', upsert: false });

        if (errorSubida) throw new Error(`No se pudo subir una foto: ${errorSubida.message}`);
        pathsSubidos.push(path);
        registrosFotos.push({
          orden_id: orden.id,
          tipo: 'antes',
          storage_path: path,
          nota: 'Foto enviada con la solicitud del cliente',
          subido_por: perfil.id,
        });
      }

      const { error: errorRegistros } = await supabase.from('orden_fotos').insert(registrosFotos);
      if (errorRegistros) throw new Error(`Las fotos se subieron, pero no se pudieron asociar: ${errorRegistros.message}`);

      setMotor('');
      setIdentificacion('');
      setDetalle('');
      setFotos([]);
      setMensaje({
        tipo: 'ok',
        texto: `Solicitud ${orden.codigo_seguimiento || `#${orden.id.slice(0, 8)}`} enviada con tus 2 fotos.`,
      });
      if (typeof onSolicitudCreada === 'function') onSolicitudCreada(orden);
    } catch (error) {
      let detalleError = error instanceof Error ? error.message : 'Ocurrió un error inesperado.';

      if (ordenCreada) {
        if (pathsSubidos.length > 0) {
          const { error: errorLimpiezaFotos } = await supabase.storage
            .from('ordenes-fotos')
            .remove(pathsSubidos);
          if (errorLimpiezaFotos) {
            detalleError += ` No se pudieron limpiar las fotos: ${errorLimpiezaFotos.message}.`;
          }
        }

        const { error: errorLimpiezaOrden } = await supabase
          .from('ordenes_trabajo')
          .delete()
          .eq('id', ordenCreada.id);
        if (errorLimpiezaOrden) {
          detalleError += ` La solicitud quedó creada sin completar; contacta al taller. (${errorLimpiezaOrden.message})`;
        }
      }

      setMensaje({ tipo: 'error', texto: detalleError });
    } finally {
      setGuardando(false);
    }
  };

  return (
    <form className="panel client-request-form" onSubmit={handleSubmit}>
      <div className="panel-heading">
        <div>
          <p className="eyebrow">NUEVA SOLICITUD</p>
          <h2>Cuéntanos qué necesita tu motor</h2>
        </div>
        <span className="client-request-icon"><ClipboardPlus size={20} /></span>
      </div>
      <p className="client-request-description">
        Envía los datos y 2 fotos de referencia. El taller revisará tu solicitud y actualizará el avance aquí.
      </p>

      {mensaje && (
        <div
          className={`message ${mensaje.tipo === 'ok' ? 'message-success' : 'message-error'}`}
          role={mensaje.tipo === 'error' ? 'alert' : 'status'}
        >
          {mensaje.texto}
        </div>
      )}

      <div className="client-request-fields">
        <div className="form-field">
          <label className="form-label" htmlFor="solicitud-motor">Motor / marca / modelo *</label>
          <input
            id="solicitud-motor"
            className="form-control"
            value={motor}
            onChange={(e) => setMotor(e.target.value)}
            placeholder="Ej. VW 1.6 8v"
            required
          />
        </div>
        <div className="form-field">
          <label className="form-label" htmlFor="solicitud-identificacion">Patente o número de serie</label>
          <input
            id="solicitud-identificacion"
            className="form-control"
            value={identificacion}
            onChange={(e) => setIdentificacion(e.target.value)}
            placeholder="Opcional"
          />
        </div>
        <div className="form-field client-request-detail">
          <label className="form-label" htmlFor="solicitud-detalle">Detalle del pedido *</label>
          <textarea
            id="solicitud-detalle"
            className="form-control form-textarea"
            value={detalle}
            onChange={(e) => setDetalle(e.target.value)}
            placeholder="Describe el problema o el trabajo que necesitas."
            rows={3}
            required
          />
        </div>
        <div className="form-field client-request-photos">
          <label className="form-label" htmlFor="solicitud-fotos">Fotos de referencia *</label>
          <label className={`client-photo-picker${guardando ? ' is-disabled' : ''}`}>
            <ImagePlus size={18} />
            <span>{fotos.length === 2 ? 'Cambiar las 2 fotos' : 'Seleccionar 2 fotos'}</span>
            <input
              id="solicitud-fotos"
              type="file"
              accept="image/*"
              multiple
              disabled={guardando}
              onChange={(e) => {
                setFotos(Array.from(e.target.files || []));
                setMensaje(null);
                e.target.value = '';
              }}
            />
          </label>
          <span className="customer-search-hint">
            <Camera size={13} /> JPG, PNG o HEIC · máximo 10 MB cada una
          </span>
          {fotos.length > 0 && (
            <span className={`client-photo-count${fotos.length !== 2 ? ' has-error' : ''}`}>
              {fotos.length === 2 ? fotos.map((foto) => foto.name).join(' · ') : `${fotos.length} seleccionada(s); debes elegir exactamente 2.`}
            </span>
          )}
        </div>
      </div>

      <div className="form-actions">
        <button type="submit" className="button button-primary" disabled={guardando}>
          <ClipboardPlus size={17} />
          {guardando ? 'Enviando solicitud...' : 'Enviar solicitud'}
        </button>
      </div>
    </form>
  );
}
