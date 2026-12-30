import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { AppModule } from './app.module';
import { ApiExceptionFilter } from './common/api-exception.filter';
import { attachRequestId } from './common/request-id.hook';
import { loadConfig } from './config';

async function bootstrap(): Promise<void> {
  const config = loadConfig();
  const app = await NestFactory.create<NestFastifyApplication>(AppModule, new FastifyAdapter(), {
    logger: ['error', 'warn', 'log'],
  });

  const fastify = app.getHttpAdapter().getInstance();
  fastify.addHook('onRequest', attachRequestId);
  app.useGlobalFilters(new ApiExceptionFilter());

  // Development only: the customer app runs on another port in this scaffold.
  app.enableCors({ origin: true, credentials: false });

  await app.listen({ port: config.API_PORT, host: '127.0.0.1' });
  Logger.log(`API listening on http://127.0.0.1:${config.API_PORT}`, 'Bootstrap');
}

void bootstrap();
