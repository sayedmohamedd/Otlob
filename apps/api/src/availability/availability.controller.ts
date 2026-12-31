import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import type { MenuAvailability, MenuAvailabilityItem, SoldOutRequest } from '@dar/contracts';
import { soldOutRequestSchema } from '@dar/contracts';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { DeviceGuard } from '../auth/device.guard';
// eslint-disable-next-line @typescript-eslint/consistent-type-imports -- injected at runtime
import { AvailabilityService } from './availability.service';
// eslint-disable-next-line @typescript-eslint/consistent-type-imports -- injected at runtime
import { PrismaService } from '../prisma/prisma.service';

/**
 * Menu availability, from the kitchen screen. The design puts this under menu
 * management; until staff auth exists the kitchen device token is the only
 * credential this phase has, so that is what guards it.
 */
@Controller('v1/menu-items')
@UseGuards(DeviceGuard)
export class AvailabilityController {
  constructor(
    private readonly availability: AvailabilityService,
    private readonly prisma: PrismaService,
  ) {}

  @Get()
  async list(): Promise<MenuAvailability> {
    return this.availability.list(await this.scope());
  }

  @Post(':id/sold-out')
  async setSoldOut(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(soldOutRequestSchema)) body: SoldOutRequest,
  ): Promise<MenuAvailabilityItem> {
    return this.availability.setSoldOut(await this.scope(), id, body.soldOut, null);
  }

  /** This round is one branch; the branch comes from the server, never the body. */
  private async scope(): Promise<{ tenantId: string; branchId: string }> {
    const branch = await this.prisma.branch.findFirst({
      where: { isActive: true },
      orderBy: { createdAt: 'asc' },
    });
    if (!branch) throw new Error('No active branch is configured');
    return { tenantId: branch.tenantId, branchId: branch.id };
  }
}
