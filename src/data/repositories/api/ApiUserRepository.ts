import type { User } from '@/data/entities/User'
import { UserMapper, type UserApiResponse } from '@/data/mappers/api/UserMapper'
import type { CreateUserInput, UserRepository } from '@/data/repositories/UserRepository'
import { HttpClient } from '@/data/http/HttpClient'

export class ApiUserRepository implements UserRepository {
  constructor(private readonly httpClient = new HttpClient()) {}

  async create(input: CreateUserInput): Promise<User> {
    const response = await this.httpClient.post<UserApiResponse>('/users', input)
    return UserMapper.toEntity(response)
  }
}
