/** Imagen de una propiedad (guardada en Cloudinary) */
export interface PropertyImageItem {
  id: string;
  url: string;
  propertyId: string;
  createdAt: Date;
}