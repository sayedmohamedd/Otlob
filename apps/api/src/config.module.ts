import { Global, Module } from '@nestjs/common';
import { loadConfig } from './config';

export const APP_CONFIG = 'APP_CONFIG';

/** One config object for the process, injected wherever it is needed. */
@Global()
@Module({
  providers: [{ provide: APP_CONFIG, useFactory: () => loadConfig() }],
  exports: [APP_CONFIG],
})
export class ConfigModule {}
