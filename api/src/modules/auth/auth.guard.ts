import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { jwtVerify } from 'jose';
import type { Request } from 'express';
import { authConstants } from './auth.configuration.js';
import { PUBLIC_ROUTE_KEY } from './public.decorator.js';

type AuthenticatedRequest = Request & {
  user?: { sub: string; email: string };
};

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly config: ConfigService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (this.config.get<string>('AUTH_ENABLED') === 'false') {
      return true;
    }

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (this.isMutation(request.method)) {
      this.assertTrustedOrigin(request);
    }

    const isPublic = this.reflector.getAllAndOverride<boolean>(
      PUBLIC_ROUTE_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (isPublic) {
      return true;
    }

    const token = request.cookies?.[authConstants.sessionCookie] as
      string | undefined;
    if (!token) {
      throw new UnauthorizedException('Authentication required');
    }

    try {
      const { payload } = await jwtVerify(token, this.jwtSecret(), {
        algorithms: ['HS256'],
        issuer: authConstants.jwtIssuer,
        audience: authConstants.jwtAudience,
      });

      if (
        typeof payload.sub !== 'string' ||
        typeof payload.email !== 'string'
      ) {
        throw new UnauthorizedException('Invalid session');
      }

      request.user = { sub: payload.sub, email: payload.email };
      return true;
    } catch (error) {
      if (error instanceof UnauthorizedException) throw error;
      throw new UnauthorizedException('Invalid or expired session');
    }
  }

  private isMutation(method: string): boolean {
    return ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method.toUpperCase());
  }

  private assertTrustedOrigin(request: Request): void {
    const origin = request.get('origin');
    const callbackUrl = this.config.getOrThrow<string>('GOOGLE_CALLBACK_URL');
    let trustedOrigin: string;
    try {
      trustedOrigin = new URL(callbackUrl).origin;
      if (!origin || new URL(origin).origin !== trustedOrigin) {
        throw new UnauthorizedException('Invalid request origin');
      }
    } catch (error) {
      if (error instanceof UnauthorizedException) throw error;
      throw new UnauthorizedException('Invalid request origin');
    }
  }

  private jwtSecret(): Uint8Array {
    return new TextEncoder().encode(
      this.config.getOrThrow<string>('AUTH_JWT_SECRET'),
    );
  }
}
