import type { User } from '@/data/entities/User'
import type { CreateUserInput, UserRepository } from '@/data/repositories/UserRepository'

export class CreateUser {
  constructor(private readonly userRepository: UserRepository) {}

  execute(input: CreateUserInput): Promise<User> {
    return this.userRepository.create(input)
  }
}
