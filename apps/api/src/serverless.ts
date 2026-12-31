import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { AppModule } from './app.module';
import { ApiExceptionFilter } from './common/api-exception.filter';
import { attachRequestId } from './common/request-id.hook';
import { APP_CONFIG } from './config.module';
import type { AppConfig } from './config';
import { OutboxPublisher } from './events/outbox.publisher';
import { KitchenService } from './kitchen/kitchen.service';
import { PrismaService } from './prisma/prisma.service';

/**
 * The API as a serverless entry point: one Nest instance per function instance,
 * initialised once and reused for every request that instance serves. Fastify's
 * `inject()` dispatches in-process, so the routes, guards, pipes and the
 * exception filter behave exactly as they do under `main.ts`.
 */
let appPromise: Promise<NestFastifyApplication> | null = null;

export function getApp(): Promise<NestFastifyApplication> {
  if (appPromise === null) {
    appPromise = (async () => {
      const app = await NestFactory.create<NestFastifyApplication>(AppModule, new FastifyAdapter(), {
        logger: ['error', 'warn'],
        // A missing or unreachable database must answer with an error, not kill
        // the function instance mid-request.
        abortOnError: false,
      });
      const fastify = app.getHttpAdapter().getInstance();
      fastify.addHook('onRequest', attachRequestId);
      app.useGlobalFilters(new ApiExceptionFilter());
      await app.init();
      // There is no long-lived process here: the outbox worker's 500ms interval
      // would only burn invocations. Rows are still published on every write that
      // changes a ticket, and the kitchen stream reads them straight from the
      // table, so the fan-out subscription has no consumer to serve.
      app.get(OutboxPublisher).onModuleDestroy();
      return app;
    })().catch((error: unknown) => {
      appPromise = null;
      throw error;
    });
  }
  return appPromise;
}

/** The pieces the streaming route handler needs, resolved from the same instance. */
export async function getApiServices(): Promise<{
  config: AppConfig;
  prisma: PrismaService;
  outbox: OutboxPublisher;
  kitchen: KitchenService;
}> {
  const app = await getApp();
  return {
    config: app.get<AppConfig>(APP_CONFIG),
    prisma: app.get(PrismaService),
    outbox: app.get(OutboxPublisher),
    kitchen: app.get(KitchenService),
  };
}

export { asKitchenEvent } from './kitchen/kitchen.controller';
