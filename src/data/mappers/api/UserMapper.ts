import type { User } from '@/data/entities/User'

export type UserApiResponse = { id: string; email: string; created_at: string }

export class UserMapper {
  static toEntity(response: UserApiResponse): User {
    return { id: response.id, email: response.email, createdAt: response.created_at }
  }
}
