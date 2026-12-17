import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import type { User } from '@prisma/client';

import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { FirebaseAuthGuard } from '../auth/guards/firebase-auth.guard';
import {
  DashboardService,
  type DashboardSummaryResponse,
} from './dashboard.service';
import { QueryDashboardSummaryDto } from './dto/query-dashboard-summary.dto';

@Controller('dashboard')
@UseGuards(FirebaseAuthGuard)
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get('summary')
  getSummary(
    @CurrentUser() user: User,
    @Query() query: QueryDashboardSummaryDto,
  ): Promise<DashboardSummaryResponse> {
    return this.dashboardService.getSummary(user.id, query);
  }
}
