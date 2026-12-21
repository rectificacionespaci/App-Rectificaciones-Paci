import { useCallback, useEffect, useState } from 'react';
import { Camera, ImagePlus } from 'lucide-react';
import { supabase } from '../lib/supabase';

export default function FotosOrden({ ordenId, perfilId }) {
  const [fotos, setFotos] = useState([]);
  const [tipo, setTipo] = useState('antes');
  const [nota, setNota] = useState('');
  const [subiendo, setSubiendo] = useState(false);
  const [error, setError] = useState(null);

  const obtenerFotos = useCallback(async () => {
    const { data, error: err } = await supabase
      .from('orden_fotos')
      .select('*')
      .eq('orden_id', ordenId)
      .order('created_at', { ascending: false });

    if (err) {
      return { fotos: [], error: err.message };
    }

    const filas = data || [];
    if (filas.length === 0) {
      return { fotos: [], error: null };
    }

    const paths = filas.map((f) => f.storage_path);
    const { data: signed, error: signedError } = await supabase.storage
      .from('ordenes-fotos')
      .createSignedUrls(paths, 3600);

    if (signedError) {
      return { fotos: [], error: signedError.message };
    }

    const urlMap = new Map((signed || []).map((s) => [s.path, s.signedUrl]));
    return {
      fotos: filas.map((f) => ({ ...f, url: urlMap.get(f.storage_path) || null })),
      error: null,
    };
  }, [ordenId]);

  const aplicarResultadoFotos = useCallback(({ fotos: nuevasFotos, error: errorCarga }) => {
    setError(errorCarga);
    if (!errorCarga) setFotos(nuevasFotos);
  }, []);

  useEffect(() => {
    let vigente = true;
    if (ordenId) {
      obtenerFotos().then((resultado) => {
        if (vigente) aplicarResultadoFotos(resultado);
      });
    }

    return () => {
      vigente = false;
    };
  }, [ordenId, aplicarResultadoFotos, obtenerFotos]);

  const handleUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setSubiendo(true);
    setError(null);

    const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg';
    const path = `${ordenId}/${tipo}/${Date.now()}-${crypto.randomUUID()}.${ext}`;

    const { error: errStorage } = await supabase.storage
      .from('ordenes-fotos')
      .upload(path, file, { cacheControl: '3600', upsert: false });

    if (errStorage) {
      setSubiendo(false);
      setError(errStorage.message);
      return;
    }

    const { error: errDb } = await supabase.from('orden_fotos').insert({
      orden_id: ordenId,
      tipo,
      storage_path: path,
      nota: nota.trim() || null,
      subido_por: perfilId ?? null,
    });

    setSubiendo(false);
    e.target.value = '';

    if (errDb) {
      setError(errDb.message);
      return;
    }

    setNota('');
    obtenerFotos().then(aplicarResultadoFotos);
  };

  return (
    <div className="photos-manager">
      <div className="photos-toolbar">
        <div className="photos-heading">
          <span className="photos-heading-icon">
            <Camera size={18} />
          </span>
          <div>
            <strong>Registro fotográfico</strong>
            <span>Imágenes del trabajo realizado</span>
          </div>
        </div>
        <div className="photo-upload-fields">
          <select
            value={tipo}
            onChange={(e) => setTipo(e.target.value)}
            className="form-control photo-type-select"
            aria-label="Etapa de la foto"
          >
          <option value="antes">Antes</option>
          <option value="despues">Después</option>
          </select>
          <input
            type="text"
            value={nota}
            onChange={(e) => setNota(e.target.value)}
            placeholder="Añadir una nota (opcional)"
            className="form-control photo-note-input"
          />
          <label className={`button button-primary photo-upload${subiendo ? ' is-disabled' : ''}`}>
            <ImagePlus size={17} />
            <span>{subiendo ? 'Subiendo...' : 'Subir foto'}</span>
            <input
              type="file"
              accept="image/*"
              capture="environment"
              disabled={subiendo}
              onChange={handleUpload}
              className="visually-hidden-file"
              aria-label="Seleccionar foto"
            />
          </label>
        </div>
      </div>

      {error && (
        <div className="message message-error photo-error" role="alert">
          {error}
        </div>
      )}

      {fotos.length === 0 ? (
        <div className="photos-empty">
          <Camera size={19} />
          <span>Aún no hay fotos para esta orden.</span>
        </div>
      ) : (
        <div className="photos-grid">
          {fotos.map((foto) => (
            <article key={foto.id} className="photo-card">
              <div className="photo-card-image">
                {foto.url ? (
                  <a href={foto.url} target="_blank" rel="noreferrer">
                    <img
                      src={foto.url}
                      alt={`${foto.tipo} orden ${ordenId}`}
                    />
                  </a>
                ) : (
                  <span className="photo-unavailable">Vista previa no disponible</span>
                )}
              </div>
              <div className="photo-card-copy">
                <strong>{foto.tipo === 'despues' ? 'Después' : 'Antes'}</strong>
                {foto.nota && <span>{foto.nota}</span>}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}