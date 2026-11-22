import type { ChangeEvent } from "react";
import type { PropertyImageItem } from "../../../../images/domain/entities/image.entity";
import { MAX_IMAGES } from "../../../application/usecases/manage-property-images.use-case";
import { optimizedImage } from "../image-url";
import "./PropertyImagesEditor.css";

type Props = {
  images: PropertyImageItem[];
  uploading: { done: number; total: number } | null;
  deletingId: string | null;
  error: string | null;
  /** Cuántas imágenes del último intento no se pudieron subir */
  failedCount: number;
  onAdd: (files: File[]) => void;
  /** Pide confirmar antes de eliminar (el diálogo lo muestra el modal) */
  onAskRemove: (image: PropertyImageItem) => void;
};

/** Sección "Imágenes" del formulario de edición: ver, agregar y eliminar */
export function PropertyImagesEditor({
  images,
  uploading,
  deletingId,
  error,
  failedCount,
  onAdd,
  onAskRemove,
}: Props) {
  const busy = uploading !== null || deletingId !== null;
  const full = images.length >= MAX_IMAGES;
  const blocked = busy || full;

  const handleFiles = (e: ChangeEvent<HTMLInputElement>) => {
    onAdd(Array.from(e.target.files ?? []));
    e.target.value = ""; // permite volver a elegir el mismo archivo
  };

  return (
    <div className="pimg">
      <p className="pform__section">Imágenes</p>

      <input
        id="ep-images"
        type="file"
        accept="image/*"
        multiple
        hidden
        disabled={blocked}
        onChange={handleFiles}
      />
      <label
        htmlFor="ep-images"
        className={`pform__upload${blocked ? " pimg__upload--disabled" : ""}`}
      >
        {uploading ? "Subiendo..." : "Agregar imágenes"}
      </label>

      <p className="pform__help">
        {images.length} de {MAX_IMAGES} imágenes · hasta 5 MB cada una. La
        primera es la portada.
        {full && " Ya llegaste al límite: elimina una para agregar otra."}
      </p>

      {uploading && (
        <p className="pform__status" role="status">
          Subiendo imagen {uploading.done} de {uploading.total}...
        </p>
      )}

      {failedCount > 0 && (
        <p className="pform__warning" role="alert">
          {failedCount === 1
            ? "1 imagen no se pudo subir. Inténtalo de nuevo."
            : `${failedCount} imágenes no se pudieron subir. Inténtalo de nuevo.`}
        </p>
      )}

      {error && (
        <p className="pform__error" role="alert">
          {error}
        </p>
      )}

      {images.length === 0 ? (
        <p className="pform__help">Esta propiedad todavía no tiene imágenes.</p>
      ) : (
        <ul className="pform__thumbs">
          {images.map((image, i) => (
            <li
              key={image.id}
              className={`pform__thumb${
                deletingId === image.id ? " pimg__thumb--deleting" : ""
              }`}
            >
              <img
                src={optimizedImage(image.url, 240)}
                alt={`Imagen ${i + 1} de la propiedad`}
                loading="lazy"
              />
              {i === 0 && <span className="pform__cover">Portada</span>}
              <button
                type="button"
                className="pform__remove"
                onClick={() => onAskRemove(image)}
                disabled={busy}
                aria-label={`Eliminar imagen ${i + 1}`}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}