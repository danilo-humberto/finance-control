import { Controller, Get } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';

type HealthResponse = {
  status: 'ok';
  service: 'finance-control-api';
};

@SkipThrottle()
@Controller('health')
export class HealthController {
  @Get()
  getHealth(): HealthResponse {
    return {
      status: 'ok',
      service: 'finance-control-api',
    };
  }
}
