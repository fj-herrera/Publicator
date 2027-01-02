import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { OAuth2Client } from 'google-auth-library';
import { AuthController } from './auth.controller.js';
import { AuthGuard } from './auth.guard.js';
import { AuthService, GOOGLE_OAUTH_CLIENT } from './auth.service.js';

@Module({
  controllers: [AuthController],
  providers: [
    {
      provide: GOOGLE_OAUTH_CLIENT,
      inject: [ConfigService],
      useFactory: (config: ConfigService): OAuth2Client | null => {
        if (config.get<string>('AUTH_ENABLED') !== 'true') return null;
        return new OAuth2Client(
          config.getOrThrow<string>('GOOGLE_CLIENT_ID'),
          config.getOrThrow<string>('GOOGLE_CLIENT_SECRET'),
          config.getOrThrow<string>('GOOGLE_CALLBACK_URL'),
        );
      },
    },
    {
      provide: AuthService,
      inject: [ConfigService, GOOGLE_OAUTH_CLIENT],
      useFactory: (config: ConfigService, client: OAuth2Client | null) =>
        new AuthService(config, client),
    },
    AuthGuard,
    { provide: APP_GUARD, useExisting: AuthGuard },
  ],
})
export class AuthModule {}
