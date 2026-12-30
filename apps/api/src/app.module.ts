import { Module } from '@nestjs/common';
import { HealthController } from './health/health.controller';
import { MenuModule } from './menu/menu.module';
import { PrismaModule } from './prisma/prisma.module';

@Module({
  imports: [PrismaModule, MenuModule],
  controllers: [HealthController],
})
export class AppModule {}
