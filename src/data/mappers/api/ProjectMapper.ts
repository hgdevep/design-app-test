import type { Project } from '@/data/entities/Project'

export type ProjectApiResponse = { id: string; name: string; description?: string; created_at: string }

export class ProjectMapper {
  static toEntity(response: ProjectApiResponse): Project {
    return { id: response.id, name: response.name, description: response.description ?? '', createdAt: response.created_at }
  }
}
