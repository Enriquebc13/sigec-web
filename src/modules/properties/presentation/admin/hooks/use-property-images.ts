import { useState } from "react";
import { ApiError } from "../../../../../core/http/api-client";
import { ImageApiRepository } from "../../../../images/infrastructure/repositories/image-api.repository";
import type { PropertyImageItem } from "../../../../images/domain/entities/image.entity";
import { ManagePropertyImagesUseCase } from "../../../application/usecases/manage-property-images.use-case";
import type { PropertyId } from "../../../domain/entities/property.entity";

const useCase = new ManagePropertyImagesUseCase(new ImageApiRepository());

function toMessage(err: unknown): string {
  if (err instanceof ApiError && err.status === 403) {
    return "No tienes permisos para modificar las imágenes";
  }
  if (err instanceof TypeError) return "No se pudo conectar con el servidor";
  return err instanceof Error ? err.message : "No se pudo completar la acción";
}

/**
 * Imágenes de una propiedad que se está editando. Cada acción se guarda al
 * momento en la API (no espera al botón "Guardar cambios" del formulario).
 */
export function usePropertyImages(
  propertyId: PropertyId,
  initialImages: PropertyImageItem[],
) {
  const [images, setImages] = useState<PropertyImageItem[]>(initialImages);
  const [uploading, setUploading] = useState<{ done: number; total: number } | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [failedCount, setFailedCount] = useState(0);
  // true si se subió o eliminó algo: el listado de fondo debe recargarse al cerrar
  const [changed, setChanged] = useState(false);

  const add = async (files: File[]) => {
    if (files.length === 0) return;
    setError(null);
    setFailedCount(0);
    setUploading({ done: 0, total: files.length });

    try {
      const result = await useCase.add(propertyId, files, images.length, (done, total) =>
        setUploading({ done, total }),
      );
      setImages(result.images);
      setFailedCount(result.failedFiles.length);
      if (result.failedFiles.length < files.length) setChanged(true);
    } catch (err) {
      setError(toMessage(err));
    } finally {
      setUploading(null);
    }
  };

  /** Devuelve true si se eliminó (para que el diálogo de confirmación se cierre) */
  const remove = async (image: PropertyImageItem): Promise<boolean> => {
    setError(null);
    setFailedCount(0);
    setDeletingId(image.id);

    try {
      setImages(await useCase.remove(propertyId, image.id));
      setChanged(true);
      return true;
    } catch (err) {
      setError(toMessage(err));
      return false;
    } finally {
      setDeletingId(null);
    }
  };

  const clearError = () => setError(null);

  return {
    images,
    uploading,
    deletingId,
    error,
    failedCount,
    changed,
    busy: uploading !== null || deletingId !== null,
    add,
    remove,
    clearError,
  };
}