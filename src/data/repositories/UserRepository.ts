import type { User } from '@/data/entities/User'

export interface CreateUserInput {
  email?: string
  phone?: string
  password: string
  name: string
}

export interface UserRepository {
  create(input: CreateUserInput): Promise<User>
}
