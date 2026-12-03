import { NestFactory } from '@nestjs/core';
import { ValidationPipe, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { join } from 'path';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: ['error', 'warn', 'log', 'debug'],
  });
  const config = app.get(ConfigService);
  const port = Number(config.get('API_PORT') || 4000);
  const origin = config.get('WEB_ORIGIN') || 'http://localhost:5173';

  app.setGlobalPrefix(config.get('API_PREFIX') || 'api');
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: false,
    }),
  );

  app.enableCors({
    origin: origin.split(',').map((o) => o.trim()),
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Accept-Language'],
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: false,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  const uploadDir = config.get('UPLOAD_DIR') || 'uploads';
  app.useStaticAssets(join(process.cwd(), uploadDir), {
    prefix: '/uploads/',
    maxAge: '7d',
  });

  const swaggerConfig = new DocumentBuilder()
    .setTitle('SMART CIVIC API')
    .setDescription(
      'AI-powered smart civic issue reporting and management REST API. Role-based access control for citizens, administrators, department officers and field workers.',
    )
    .setVersion('1.0.0')
    .addBearerAuth()
    .addTag('auth', 'Authentication and registration approval flows')
    .addTag('complaints', 'Complaint lifecycle and tracking')
    .addTag('analytics', 'Public and role-scoped analytics')
    .addTag('ai', 'AI classification, chatbot and transcription')
    .build();
  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('docs', app, document, {
    swaggerOptions: { persistAuthorization: true },
    customSiteTitle: 'SMART CIVIC API Docs',
  });

  const host = config.get('API_HOST') || '0.0.0.0';
  await app.listen(port, host);
  Logger.log(`SMART CIVIC API running on http://localhost:${port}/api`, 'Bootstrap');
  Logger.log(`Swagger docs at http://localhost:${port}/docs`, 'Bootstrap');
}
bootstrap();
