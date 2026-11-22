import type { PropertyImageItem } from "../../../images/domain/entities/image.entity";
import type { ImageRepository } from "../../../images/domain/interfaces/image.repository";
import type { PropertyId } from "../../domain/entities/property.entity";

export const MAX_IMAGES = 8;
const MAX_SIZE_MB = 5; // mismo límite que al crear la propiedad

export type ProgressCallback = (done: number, total: number) => void;

export interface AddImagesResult {
  /** Lista actualizada de imágenes de la propiedad */
  images: PropertyImageItem[];
  /** Archivos que no se pudieron subir; vacío si todo salió bien */
  failedFiles: File[];
}

/** Agregar y eliminar imágenes de una propiedad que ya existe */
export class ManagePropertyImagesUseCase {
  private readonly imageRepository: ImageRepository;

  constructor(imageRepository: ImageRepository) {
    this.imageRepository = imageRepository;
  }

  async add(
    propertyId: PropertyId,
    files: File[],
    currentCount: number,
    onProgress?: ProgressCallback,
  ): Promise<AddImagesResult> {
    this.validate(files, currentCount);

    // Una por una y en orden
    const failedFiles: File[] = [];
    for (const [index, file] of files.entries()) {
      try {
        await this.imageRepository.upload(propertyId, file);
      } catch {
        failedFiles.push(file);
      }
      onProgress?.(index + 1, files.length);
    }

    return { images: await this.list(propertyId), failedFiles };
  }

  async remove(
    propertyId: PropertyId,
    imageId: string,
  ): Promise<PropertyImageItem[]> {
    if (!imageId) {
      throw new Error("No se pudo identificar la imagen");
    }
    await this.imageRepository.remove(imageId);
    return this.list(propertyId);
  }

  // La más antigua primero: es la portada
  private async list(propertyId: PropertyId): Promise<PropertyImageItem[]> {
    const images = await this.imageRepository.listByProperty(propertyId);
    return [...images].sort(
      (a, b) => a.createdAt.getTime() - b.createdAt.getTime(),
    );
  }

  private validate(files: File[], currentCount: number): void {
    if (currentCount + files.length > MAX_IMAGES) {
      const free = Math.max(0, MAX_IMAGES - currentCount);
      throw new Error(
        `Máximo ${MAX_IMAGES} imágenes por propiedad. Ya tiene ${currentCount}, puedes agregar ${free} más.`,
      );
    }
    for (const file of files) {
      if (!file.type.startsWith("image/")) {
        throw new Error(`"${file.name}" no es una imagen`);
      }
      if (file.size > MAX_SIZE_MB * 1024 * 1024) {
        throw new Error(`"${file.name}" pesa más de ${MAX_SIZE_MB} MB`);
      }
    }
  }
}