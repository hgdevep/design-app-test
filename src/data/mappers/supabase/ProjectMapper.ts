import type { Project } from '@/data/entities/Project'

export type ProjectSupabaseRow = { id: string; name: string; description: string | null; created_at: string }

export class ProjectMapper {
  static toEntity(row: ProjectSupabaseRow): Project {
    return { id: row.id, name: row.name, description: row.description ?? '', createdAt: row.created_at }
  }
}
