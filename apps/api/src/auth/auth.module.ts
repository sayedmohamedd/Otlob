import { Global, Module } from '@nestjs/common';
import { DeviceGuard } from './device.guard';
import { SessionGuard } from './session.guard';
import { SessionTokenService } from './session-token.service';

@Global()
@Module({
  providers: [SessionTokenService, SessionGuard, DeviceGuard],
  exports: [SessionTokenService, SessionGuard, DeviceGuard],
})
export class AuthModule {}
