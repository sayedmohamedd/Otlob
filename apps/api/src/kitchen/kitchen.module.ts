import { Module } from '@nestjs/common';
import { PrintingModule } from '../printing/printing.module';
import { KitchenController } from './kitchen.controller';
import { KitchenService } from './kitchen.service';

@Module({
  imports: [PrintingModule],
  controllers: [KitchenController],
  providers: [KitchenService],
})
export class KitchenModule {}
