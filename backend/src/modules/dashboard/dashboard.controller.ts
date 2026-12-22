import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import type { User } from '@prisma/client';

import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { FirebaseAuthGuard } from '../auth/guards/firebase-auth.guard';
import {
  DashboardService,
  type DashboardCommitmentForecastResponse,
  type DashboardSummaryResponse,
} from './dashboard.service';
import { QueryCommitmentForecastDto } from './dto/query-commitment-forecast.dto';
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

  @Get('commitment-forecast')
  getCommitmentForecast(
    @CurrentUser() user: User,
    @Query() query: QueryCommitmentForecastDto,
  ): Promise<DashboardCommitmentForecastResponse> {
    return this.dashboardService.getCommitmentForecast(user.id, query);
  }
}
