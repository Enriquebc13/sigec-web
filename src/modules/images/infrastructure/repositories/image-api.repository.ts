import { apiClient } from "../../../../core/http/api-client";
import type { PropertyImageItem } from "../../domain/entities/image.entity";
import type { ImageRepository } from "../../domain/interfaces/image.repository";

type ImageResponseDto = {
  id: string;
  url: string;
  propertyId: string;
  createdAt: string;
};

export class ImageApiRepository implements ImageRepository {
  async upload(propertyId: string, file: File): Promise<void> {
    const form = new FormData();
    form.append("file", file);
    form.append("propertyId", propertyId);

    await apiClient<unknown>("/images", { method: "POST", body: form });
  }

  async listByProperty(propertyId: string): Promise<PropertyImageItem[]> {
    const data = await apiClient<ImageResponseDto[]>(
      `/images/property/${propertyId}`,
    );
    return data.map((image) => ({
      id: image.id,
      url: image.url,
      propertyId: image.propertyId,
      createdAt: new Date(image.createdAt),
    }));
  }

  async remove(imageId: string): Promise<void> {
    await apiClient<unknown>(`/images/${imageId}`, { method: "DELETE" });
  }
}