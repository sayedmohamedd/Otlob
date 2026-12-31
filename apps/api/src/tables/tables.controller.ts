import { Controller, Get, UseGuards } from '@nestjs/common';
import type { TablesResponse } from '@dar/contracts';
import { DeviceGuard } from '../auth/device.guard';
// eslint-disable-next-line @typescript-eslint/consistent-type-imports -- injected at runtime
import { TablesService } from './tables.service';

@Controller('v1/tables')
@UseGuards(DeviceGuard)
export class TablesController {
  constructor(private readonly tables: TablesService) {}

  @Get()
  async list(): Promise<TablesResponse> {
    return { tables: await this.tables.list() };
  }
}
