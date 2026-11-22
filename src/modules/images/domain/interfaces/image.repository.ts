import type { PropertyImageItem } from "../entities/image.entity";

export interface ImageRepository {
  upload(propertyId: string, file: File): Promise<void>;
  /** Imágenes actuales de una propiedad (la más antigua primero = portada) */
  listByProperty(propertyId: string): Promise<PropertyImageItem[]>;
  /** Solo ADMIN. Borra la imagen de Cloudinary y de la base de datos */
  remove(imageId: string): Promise<void>;
}