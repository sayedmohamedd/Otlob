import { Module } from '@nestjs/common';
import { AuthModule } from './auth/auth.module';
import { AvailabilityModule } from './availability/availability.module';
import { ConfigModule } from './config.module';
import { EventsModule } from './events/events.module';
import { HealthController } from './health/health.controller';
import { KitchenModule } from './kitchen/kitchen.module';
import { MenuModule } from './menu/menu.module';
import { OrdersModule } from './orders/orders.module';
import { PrismaModule } from './prisma/prisma.module';
import { PrintingModule } from './printing/printing.module';
import { SessionsModule } from './sessions/sessions.module';
import { TablesModule } from './tables/tables.module';

@Module({
  imports: [
    ConfigModule,
    PrismaModule,
    AuthModule,
    EventsModule,
    MenuModule,
    AvailabilityModule,
    SessionsModule,
    OrdersModule,
    KitchenModule,
    PrintingModule,
    TablesModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
