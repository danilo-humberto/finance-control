import { Controller, Get, UseGuards } from '@nestjs/common';
import type { User } from '@prisma/client';

import { type UserResponseDto } from '../users/dto/user-response.dto';
import { UsersService } from '../users/users.service';
import { CurrentUser } from './decorators/current-user.decorator';
import { FirebaseAuthGuard } from './guards/firebase-auth.guard';

@Controller(['auth', 'users'])
export class AuthController {
  constructor(private readonly usersService: UsersService) {}

  @Get('me')
  @UseGuards(FirebaseAuthGuard)
  getMe(@CurrentUser() user: User): UserResponseDto {
    return this.usersService.getCurrentUser(user);
  }
}
