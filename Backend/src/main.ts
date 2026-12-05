import 'dotenv/config';
import {
  type INestApplication,
  ValidationPipe,
  VersioningType,
} from '@nestjs/common';
import type { CorsOptions } from '@nestjs/common/interfaces/external/cors-options.interface';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import { AppModule } from './app.module';
import { CSRF_HEADER_NAME, getSessionCookieName } from './common';

function resolveCorsOptions(): CorsOptions {
  const origins = (process.env.FRONTEND_URLS ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);

  return {
    origin: origins.length > 0 ? origins : false,
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      CSRF_HEADER_NAME,
      'Last-Event-ID',
    ],
  };
}

function setupSwagger(app: INestApplication): void {
  if (process.env.SWAGGER_ENABLED === 'false') {
    return;
  }

  const document = SwaggerModule.createDocument(
    app,
    new DocumentBuilder()
      .setTitle('GDG API')
      .setVersion('1.0')
      .addCookieAuth(getSessionCookieName())
      .build(),
  );

  SwaggerModule.setup(
    process.env.SWAGGER_PATH?.trim() || 'api/docs',
    app,
    document,
  );
}

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.setGlobalPrefix(process.env.API_PREFIX?.trim() || 'api');
  app.enableVersioning({
    type: VersioningType.URI,
    defaultVersion: process.env.API_DEFAULT_VERSION?.trim() || '1',
  });

  app.use(cookieParser());
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
    }),
  );
  app.enableCors(resolveCorsOptions());
  setupSwagger(app);

  await app.listen(process.env.PORT ?? 3000);
}
void bootstrap();
