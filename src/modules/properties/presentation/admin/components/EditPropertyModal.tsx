import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import type { UpdatePropertyDto } from "../../../application/dtos/update-property.dto";
import type {
  AutoRejectedRequest,
  Property,
  PropertyStatus,
  PropertyType,
} from "../../../domain/entities/property.entity";
import { ConfirmDialog } from "../../../../../components/ConfirmDialog";
import type { PropertyImageItem } from "../../../../images/domain/entities/image.entity";
import { usePropertyImages } from "../hooks/use-property-images";
import { useUpdateProperty } from "../hooks/use-update-property";
import {
  PROPERTY_STATUS_LABELS,
  PROPERTY_TYPE_LABELS,
} from "../property-labels";
import { PropertyImagesEditor } from "./PropertyImagesEditor";
import "./PropertyFormModal.css"; // estilos base del formulario (overlay, campos, botones)

type Props = {
  property: Property;
  onClose: () => void;
  /** Se llama cuando los cambios quedaron guardados, con las solicitudes que la API rechazó sola */
  onSaved: (autoRejected: AutoRejectedRequest[]) => void;
  /** Se llama al cerrar si se subieron o eliminaron imágenes, para recargar el listado */
  onImagesChanged?: () => void;
};

type FormState = {
  title: string;
  description: string;
  price: string;
  maintenanceCost: string;
  dimensions: string;
  floor: string;
  type: PropertyType;
  status: PropertyStatus;
  amenities: string;
  street: string;
  city: string;
  state: string;
  zipCode: string;
};

const toForm = (p: Property): FormState => ({
  title: p.title,
  description: p.description ?? "",
  price: String(p.price),
  maintenanceCost: p.maintenanceCost === null ? "" : String(p.maintenanceCost),
  dimensions: p.dimensions ?? "",
  floor: p.floor === null ? "" : String(p.floor),
  type: p.type,
  status: p.status,
  amenities: p.amenities ?? "",
  street: p.address.street,
  city: p.address.city,
  state: p.address.state,
  zipCode: p.address.zipCode,
});

// Solo los campos que cambiaron (la API usa whitelist: nada de campos de más)
function buildChanges(property: Property, form: FormState): UpdatePropertyDto {
  const changes: UpdatePropertyDto = {};

  const title = form.title.trim();
  if (title !== property.title) changes.title = title;

  const description = form.description.trim();
  if (description !== (property.description ?? "")) {
    changes.description = description;
  }

  const price = Number(form.price);
  if (price !== property.price) changes.price = price;

  const maintenanceCost =
    form.maintenanceCost === "" ? null : Number(form.maintenanceCost);
  if (maintenanceCost !== property.maintenanceCost) {
    changes.maintenanceCost = maintenanceCost;
  }

  const dimensions = form.dimensions.trim();
  if (dimensions !== (property.dimensions ?? "")) {
    changes.dimensions = dimensions;
  }

  const floor = form.floor === "" ? null : Number(form.floor);
  if (floor !== property.floor) changes.floor = floor;

  if (form.type !== property.type) changes.type = form.type;
  if (form.status !== property.status) changes.status = form.status;

  const amenities = form.amenities.trim();
  if (amenities !== (property.amenities ?? "")) changes.amenities = amenities;

  // Si cambia cualquier dato de la dirección, se manda la dirección completa
  const address = {
    street: form.street.trim(),
    city: form.city.trim(),
    state: form.state.trim(),
    zipCode: form.zipCode.trim(),
  };
  const current = property.address;
  if (
    address.street !== current.street ||
    address.city !== current.city ||
    address.state !== current.state ||
    address.zipCode !== current.zipCode
  ) {
    changes.address = address;
  }

  return changes;
}

export function EditPropertyModal({
  property,
  onClose,
  onSaved,
  onImagesChanged,
}: Props) {
  const { update, loading, error } = useUpdateProperty();
  const imageState = usePropertyImages(property.id, property.images);
  // Imagen que el admin pidió eliminar (se confirma en un diálogo)
  const [imageToDelete, setImageToDelete] = useState<PropertyImageItem | null>(null);
  const [form, setForm] = useState<FormState>(() => toForm(property));
  const [noChanges, setNoChanges] = useState(false);
  // Confirmación antes de volver a publicar una propiedad rentada o reservada
  const [confirming, setConfirming] = useState(false);

  // Guardando datos o subiendo/eliminando imágenes: no se puede cerrar
  const busy = loading || imageState.busy;

  // Al cerrar, si hubo cambios de imágenes se recarga el listado de fondo
  const imagesChanged = imageState.changed;
  const close = () => {
    if (imagesChanged) onImagesChanged?.();
    onClose();
  };

  // Cerrar con Escape (no mientras se guarda ni con un diálogo de confirmación abierto)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || busy || confirming || imageToDelete) return;
      if (imagesChanged) onImagesChanged?.();
      onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose, onImagesChanged, busy, confirming, imageToDelete, imagesChanged]);

  const set =
    (field: keyof FormState) =>
    (
      e: ChangeEvent<
        HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
      >,
    ) =>
      setForm((prev) => ({ ...prev, [field]: e.target.value }));

  const needsConfirmation =
    form.status === "AVAILABLE" &&
    (property.status === "RENTED" || property.status === "RESERVED");

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setNoChanges(false);

    const changes = buildChanges(property, form);
    if (Object.keys(changes).length === 0) {
      setNoChanges(true);
      return;
    }

    // Volver a publicar una propiedad rentada/reservada cancela su contrato o trato
    if (needsConfirmation) {
      setConfirming(true);
      return;
    }

    await save(changes);
  };

  const save = async (changes: UpdatePropertyDto) => {
    const autoRejected = await update(property.id, changes);
    if (autoRejected) onSaved(autoRejected);
  };

  const confirmAndSave = () => save(buildChanges(property, form));

  const message = noChanges ? "No hiciste ningún cambio" : error;

  // Avisa qué pasará con las solicitudes antes de guardar el cambio de estado
  const statusWarning =
    form.status === property.status
      ? null
      : form.status === "RENTED"
        ? "Al guardar, las solicitudes pendientes de esta propiedad se rechazarán automáticamente."
        : property.status === "RENTED" && form.status === "AVAILABLE"
          ? "Al guardar, se da por cancelado el contrato: la solicitud aprobada se rechazará y la propiedad volverá al catálogo."
          : property.status === "RESERVED" && form.status === "AVAILABLE"
            ? "Al guardar, la solicitud aprobada de esta propiedad se rechazará y la fila de espera continuará."
            : null;

  return (
    <>
    <div
      className="pform__overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) close();
      }}
    >
      <div
        className="pform"
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-property-title"
      >
        <h2 id="edit-property-title" className="pform__title">
          Editar propiedad
        </h2>

        <form onSubmit={handleSubmit}>
          <fieldset className="pform__fields" disabled={loading}>
            <div className="pform__field">
              <label htmlFor="ep-title">Título *</label>
              <input
                id="ep-title"
                className="pform__input"
                value={form.title}
                onChange={set("title")}
                required
              />
            </div>

            <div className="pform__grid">
              <div className="pform__field">
                <label htmlFor="ep-type">Tipo *</label>
                <select
                  id="ep-type"
                  className="pform__input"
                  value={form.type}
                  onChange={set("type")}
                >
                  {(Object.keys(PROPERTY_TYPE_LABELS) as PropertyType[]).map(
                    (type) => (
                      <option key={type} value={type}>
                        {PROPERTY_TYPE_LABELS[type]}
                      </option>
                    ),
                  )}
                </select>
              </div>

              <div className="pform__field">
                <label htmlFor="ep-status">Estado *</label>
                <select
                  id="ep-status"
                  className="pform__input"
                  value={form.status}
                  onChange={set("status")}
                >
                  {(
                    Object.keys(PROPERTY_STATUS_LABELS) as PropertyStatus[]
                  ).map((status) => (
                    <option key={status} value={status}>
                      {PROPERTY_STATUS_LABELS[status]}
                    </option>
                  ))}
                </select>
                {statusWarning && (
                  <p className="pform__status-warning" role="note">
                    ⚠️ {statusWarning}
                  </p>
                )}
              </div>

              <div className="pform__field">
                <label htmlFor="ep-price">Precio *</label>
                <input
                  id="ep-price"
                  type="number"
                  min="0"
                  step="0.01"
                  className="pform__input"
                  value={form.price}
                  onChange={set("price")}
                  required
                />
              </div>

              <div className="pform__field">
                <label htmlFor="ep-maintenance">Costo de mantenimiento</label>
                <input
                  id="ep-maintenance"
                  type="number"
                  min="0"
                  step="0.01"
                  className="pform__input"
                  value={form.maintenanceCost}
                  onChange={set("maintenanceCost")}
                />
              </div>

              <div className="pform__field">
                <label htmlFor="ep-floor">Piso</label>
                <input
                  id="ep-floor"
                  type="number"
                  step="1"
                  className="pform__input"
                  value={form.floor}
                  onChange={set("floor")}
                />
              </div>

              <div className="pform__field">
                <label htmlFor="ep-dimensions">Dimensiones</label>
                <input
                  id="ep-dimensions"
                  className="pform__input"
                  value={form.dimensions}
                  onChange={set("dimensions")}
                />
              </div>
            </div>

            <div className="pform__field">
              <label htmlFor="ep-amenities">Amenidades</label>
              <input
                id="ep-amenities"
                className="pform__input"
                value={form.amenities}
                onChange={set("amenities")}
              />
            </div>

            <div className="pform__field">
              <label htmlFor="ep-description">Descripción</label>
              <textarea
                id="ep-description"
                className="pform__input pform__textarea"
                rows={3}
                value={form.description}
                onChange={set("description")}
              />
            </div>

            <p className="pform__section">Dirección</p>
            <div className="pform__grid">
              <div className="pform__field pform__field--wide">
                <label htmlFor="ep-street">Calle y número *</label>
                <input
                  id="ep-street"
                  className="pform__input"
                  value={form.street}
                  onChange={set("street")}
                  required
                />
              </div>
              <div className="pform__field">
                <label htmlFor="ep-city">Ciudad *</label>
                <input
                  id="ep-city"
                  className="pform__input"
                  value={form.city}
                  onChange={set("city")}
                  required
                />
              </div>
              <div className="pform__field">
                <label htmlFor="ep-state">Estado *</label>
                <input
                  id="ep-state"
                  className="pform__input"
                  value={form.state}
                  onChange={set("state")}
                  required
                />
              </div>
              <div className="pform__field">
                <label htmlFor="ep-zip">Código postal *</label>
                <input
                  id="ep-zip"
                  className="pform__input"
                  value={form.zipCode}
                  onChange={set("zipCode")}
                  required
                />
              </div>
            </div>
          </fieldset>

          {/* Las imágenes se guardan al momento, sin esperar a "Guardar cambios" */}
          <PropertyImagesEditor
            images={imageState.images}
            uploading={imageState.uploading}
            deletingId={imageState.deletingId}
            error={imageState.error}
            failedCount={imageState.failedCount}
            onAdd={imageState.add}
            onAskRemove={(image) => {
              imageState.clearError();
              setImageToDelete(image);
            }}
          />

          {message && (
            <p className="pform__error" role="alert">
              {message}
            </p>
          )}

          <div className="pform__actions">
            <button
              type="button"
              className="pform__btn pform__btn--ghost"
              onClick={close}
              disabled={busy}
            >
              Cancelar
            </button>
            <button type="submit" className="pform__btn" disabled={busy}>
              {loading ? "Guardando..." : "Guardar cambios"}
            </button>
          </div>
        </form>
      </div>
    </div>

    {imageToDelete && (
      <ConfirmDialog
        title="Eliminar imagen"
        message={
          imageState.images[0]?.id === imageToDelete.id && imageState.images.length > 1
            ? "Vas a eliminar la portada de la propiedad: la siguiente imagen pasará a ser la portada. La imagen se borra para siempre y no se puede deshacer. ¿Continuar?"
            : "La imagen se borra para siempre y no se puede deshacer. ¿Seguro que quieres eliminarla?"
        }
        confirmLabel="Sí, eliminar"
        cancelLabel="Cancelar"
        danger
        loading={imageState.deletingId === imageToDelete.id}
        error={imageState.error}
        onConfirm={async () => {
          if (await imageState.remove(imageToDelete)) setImageToDelete(null);
        }}
        onCancel={() => {
          imageState.clearError();
          setImageToDelete(null);
        }}
      />
    )}

    {confirming && (
      <ConfirmDialog
        title={
          property.status === "RENTED"
            ? "Volver a publicar propiedad rentada"
            : "Liberar reserva"
        }
        message={
          property.status === "RENTED"
            ? `«${property.title}» está rentada. Si la pasas a «Disponible» se dará por cancelado el contrato: la solicitud aprobada se rechazará y la propiedad volverá a aparecer en el catálogo. Hazlo solo si ya hablaste con el cliente y confirmó que deja el local. ¿Seguro que quieres volver a publicarla?`
            : `«${property.title}» está reservada por un trato en curso. Si la pasas a «Disponible», la solicitud aprobada se rechazará y el siguiente de la lista de espera pasará a ser el primero. ¿Seguro que quieres continuar?`
        }
        confirmLabel={
          property.status === "RENTED" ? "Sí, volver a publicar" : "Sí, liberar"
        }
        cancelLabel="Volver"
        danger
        loading={loading}
        error={error}
        onConfirm={confirmAndSave}
        onCancel={() => setConfirming(false)}
      />
    )}
    </>
  );
}