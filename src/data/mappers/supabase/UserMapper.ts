import type { User } from '@/data/entities/User'

export type UserSupabaseRow = {
  id: string
  email: string
  created_at: string
}

export class UserMapper {
  static toEntity(row: UserSupabaseRow): User {
    return { id: row.id, email: row.email, createdAt: row.created_at }
  }
}
