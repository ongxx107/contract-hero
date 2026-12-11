import { Controller, Get } from '@nestjs/common';

/** Liveness check for the load balancer / container orchestrator. */
@Controller('health')
export class HealthController {
  @Get()
  check(): { status: 'ok' } {
    return { status: 'ok' };
  }
}
