import {
  BadGatewayException,
  Controller,
  ExecutionContext,
  ForbiddenException,
  Get,
  NotFoundException,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { LoginTicket, type TokenPayload } from 'google-auth-library';
import { jwtVerify, SignJWT } from 'jose';
import cookieParser from 'cookie-parser';
import type { Request, Response } from 'express';
import request from 'supertest';
import { AuthGuard } from './auth.guard.js';
import { authConstants, validateEnvironment } from './auth.configuration.js';
import { AuthModule } from './auth.module.js';
import {
  AuthService,
  GOOGLE_OAUTH_CLIENT,
  type GoogleIdentityClient,
} from './auth.service.js';
import { PUBLIC_ROUTE_KEY } from './public.decorator.js';

const clientId = 'client.apps.googleusercontent.com';
const jwtSecret =
  'a sufficiently long test-only secret with more than 32 bytes';
const callbackUrl = 'http://localhost:5173/api/auth/google/callback';

@Controller('business')
class BusinessProbeController {
  @Get()
  get() {
    return { ok: true };
  }

  @Post()
  create() {
    return { created: true };
  }
}

function enabledConfig(overrides: Record<string, string> = {}) {
  return new ConfigService({
    AUTH_ENABLED: 'true',
    GOOGLE_CLIENT_ID: clientId,
    GOOGLE_CLIENT_SECRET: 'test-secret',
    GOOGLE_ALLOWED_EMAIL: 'admin@example.com',
    GOOGLE_CALLBACK_URL: callbackUrl,
    AUTH_JWT_SECRET: jwtSecret,
    ...overrides,
  });
}

type MockResponse = Response & {
  cookieMock: ReturnType<typeof vi.fn>;
  clearCookieMock: ReturnType<typeof vi.fn>;
};

function responseMock(): MockResponse {
  const cookieMock = vi.fn();
  const clearCookieMock = vi.fn();
  return {
    cookie: cookieMock,
    clearCookie: clearCookieMock,
    cookieMock,
    clearCookieMock,
  } as unknown as MockResponse;
}

function googleClient(identity: TokenPayload) {
  const generateCodeVerifierAsync = vi.fn().mockResolvedValue({
    codeVerifier: 'verifier',
    codeChallenge: 'challenge',
  });
  const generateAuthUrl = vi.fn(
    (options: Parameters<GoogleIdentityClient['generateAuthUrl']>[0]) => {
      const url = new URL('https://accounts.google.test/oauth');
      url.searchParams.set('state', options.state ?? '');
      url.searchParams.set('code_challenge', options.code_challenge ?? '');
      url.searchParams.set(
        'code_challenge_method',
        options.code_challenge_method ?? '',
      );
      return url.toString();
    },
  );
  const getToken = vi.fn().mockResolvedValue({
    tokens: { id_token: 'google-id-token' },
  });
  const verifyIdToken = vi
    .fn()
    .mockResolvedValue(new LoginTicket('', identity));
  const client: GoogleIdentityClient = {
    generateCodeVerifierAsync,
    generateAuthUrl,
    getToken,
    verifyIdToken,
  };
  return {
    client,
    generateAuthUrl,
    getToken,
    verifyIdToken,
  };
}

describe('authentication configuration', () => {
  it('accepts explicit AUTH_ENABLED=false without Google credentials', () => {
    expect(validateEnvironment({ AUTH_ENABLED: 'false' }).AUTH_ENABLED).toBe(
      'false',
    );
  });

  it('accepts explicit AUTH_ENABLED=true with complete credentials', () => {
    expect(
      validateEnvironment({
        AUTH_ENABLED: 'true',
        GOOGLE_CLIENT_ID: clientId,
        GOOGLE_CLIENT_SECRET: 'secret',
        GOOGLE_ALLOWED_EMAIL: 'admin@example.com',
        GOOGLE_CALLBACK_URL: callbackUrl,
        AUTH_JWT_SECRET: jwtSecret,
      }).AUTH_ENABLED,
    ).toBe('true');
  });

  it.each([undefined, '', 'TRUE', '0', 'yes'])(
    'rejects invalid AUTH_ENABLED=%j',
    (enabled) => {
      expect(() => validateEnvironment({ AUTH_ENABLED: enabled })).toThrow(
        'AUTH_ENABLED must be explicitly set to true or false',
      );
    },
  );

  it('requires OAuth and signing configuration when enabled', () => {
    expect(() => validateEnvironment({ AUTH_ENABLED: 'true' })).toThrow(
      'GOOGLE_CLIENT_ID is required when AUTH_ENABLED=true',
    );
  });

  it('normalizes the allowlisted email and validates callback and JWT secret', () => {
    const config = {
      AUTH_ENABLED: 'true',
      GOOGLE_CLIENT_ID: clientId,
      GOOGLE_CLIENT_SECRET: 'secret',
      GOOGLE_ALLOWED_EMAIL: ' Admin@Example.com ',
      GOOGLE_CALLBACK_URL: callbackUrl,
      AUTH_JWT_SECRET: jwtSecret,
    };

    expect(validateEnvironment(config).GOOGLE_ALLOWED_EMAIL).toBe(
      'admin@example.com',
    );
    expect(() =>
      validateEnvironment({
        ...config,
        GOOGLE_CALLBACK_URL: 'http://example.com/cb',
      }),
    ).toThrow('GOOGLE_CALLBACK_URL must use HTTPS except on localhost');
    expect(() =>
      validateEnvironment({ ...config, AUTH_JWT_SECRET: 'short' }),
    ).toThrow('AUTH_JWT_SECRET must contain at least 32 bytes');
  });
});

describe('Google OAuth and own session', () => {
  const identity = (overrides: Partial<TokenPayload> = {}): TokenPayload => ({
    iss: 'https://accounts.google.com',
    aud: clientId,
    iat: 1_767_198_000,
    exp: 1_767_198_360,
    sub: 'google-user-id',
    email: ' ADMIN@example.com ',
    email_verified: true,
    nonce: 'nonce',
    ...overrides,
  });

  it('starts OIDC authorization with state, nonce and PKCE cookies', async () => {
    const client = googleClient(identity());
    const service = new AuthService(enabledConfig(), client.client);
    const response = responseMock();

    const authorizationUrl = await service.startGoogleLogin(
      '/publications/12/edit',
      response,
    );

    const url = new URL(authorizationUrl);
    expect(url.searchParams.get('nonce')).toBeTruthy();
    expect(url.searchParams.get('state')).toBeTruthy();
    expect(url.searchParams.get('code_challenge')).toBe('challenge');
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(client.generateAuthUrl).toHaveBeenCalledWith(
      expect.objectContaining({ scope: ['openid', 'email'] }),
    );
    expect(response.cookieMock).toHaveBeenCalledTimes(4);
  });

  it('verifies Google identity, email allowlist and creates a secure session cookie', async () => {
    const client = googleClient(identity());
    const service = new AuthService(
      enabledConfig({ NODE_ENV: 'production' }),
      client.client,
    );
    const response = responseMock();
    const returnTo = await service.completeGoogleLogin(
      'authorization-code',
      'state',
      {
        [authConstants.stateCookie]: 'state',
        [authConstants.nonceCookie]: 'nonce',
        [authConstants.verifierCookie]: 'verifier',
        [authConstants.returnToCookie]: '/publications/12/edit?tab=assets',
      },
      response,
    );

    expect(client.getToken).toHaveBeenCalledWith({
      code: 'authorization-code',
      codeVerifier: 'verifier',
    });
    expect(client.verifyIdToken).toHaveBeenCalledWith({
      idToken: 'google-id-token',
      audience: clientId,
    });
    expect(returnTo).toBe('/publications/12/edit?tab=assets');

    const [cookieName, token, options] = response.cookieMock.mock.calls[0];
    expect(cookieName).toBe(authConstants.sessionCookie);
    expect(options).toMatchObject({
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      maxAge: authConstants.sessionDurationSeconds * 1000,
    });
    const { payload } = await jwtVerify(
      token as string,
      new TextEncoder().encode(jwtSecret),
      {
        issuer: authConstants.jwtIssuer,
        audience: authConstants.jwtAudience,
      },
    );
    expect(payload).toMatchObject({
      sub: 'google-user-id',
      email: 'admin@example.com',
    });
  });

  it.each([
    { email_verified: false },
    { email: 'other@example.com' },
    { nonce: 'wrong-nonce' },
  ])('rejects invalid identity claims: %j', async (claims) => {
    const service = new AuthService(
      enabledConfig(),
      googleClient(identity(claims)).client,
    );

    await expect(
      service.completeGoogleLogin(
        'code',
        'state',
        {
          [authConstants.stateCookie]: 'state',
          [authConstants.nonceCookie]: 'nonce',
          [authConstants.verifierCookie]: 'verifier',
        },
        responseMock(),
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects an invalid OAuth state before exchanging the code', async () => {
    const client = googleClient(identity());
    const service = new AuthService(enabledConfig(), client.client);

    await expect(
      service.completeGoogleLogin(
        'code',
        'attacker-state',
        {
          [authConstants.stateCookie]: 'state',
          [authConstants.nonceCookie]: 'nonce',
          [authConstants.verifierCookie]: 'verifier',
        },
        responseMock(),
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(client.getToken).not.toHaveBeenCalled();
  });

  it('clears OAuth cookies when Google token exchange fails', async () => {
    const client = googleClient(identity());
    client.getToken.mockRejectedValue(new Error('provider unavailable'));
    const service = new AuthService(enabledConfig(), client.client);
    const response = responseMock();

    await expect(
      service.completeGoogleLogin(
        'code',
        'state',
        {
          [authConstants.stateCookie]: 'state',
          [authConstants.nonceCookie]: 'nonce',
          [authConstants.verifierCookie]: 'verifier',
        },
        response,
      ),
    ).rejects.toBeInstanceOf(BadGatewayException);
    expect(response.clearCookieMock).toHaveBeenCalledTimes(4);
  });

  it('clears OAuth cookies when Google ID token verification fails', async () => {
    const client = googleClient(identity());
    client.verifyIdToken.mockRejectedValue(new Error('invalid ID token'));
    const service = new AuthService(enabledConfig(), client.client);
    const response = responseMock();

    await expect(
      service.completeGoogleLogin(
        'code',
        'state',
        {
          [authConstants.stateCookie]: 'state',
          [authConstants.nonceCookie]: 'nonce',
          [authConstants.verifierCookie]: 'verifier',
        },
        response,
      ),
    ).rejects.toBeInstanceOf(BadGatewayException);
    expect(response.clearCookieMock).toHaveBeenCalledTimes(4);
  });

  it('does not expose a return URL outside the Admin origin', async () => {
    const service = new AuthService(
      enabledConfig(),
      googleClient(identity()).client,
    );
    const response = responseMock();

    const returnTo = await service.completeGoogleLogin(
      'code',
      'state',
      {
        [authConstants.stateCookie]: 'state',
        [authConstants.nonceCookie]: 'nonce',
        [authConstants.verifierCookie]: 'verifier',
        [authConstants.returnToCookie]: '//attacker.example',
      },
      response,
    );

    expect(returnTo).toBe('/');
    expect(response.cookieMock).toHaveBeenCalledWith(
      authConstants.sessionCookie,
      expect.any(String),
      expect.any(Object),
    );
  });

  it('reports the authenticated account and clears the session on logout', () => {
    const service = new AuthService(
      enabledConfig(),
      googleClient(identity()).client,
    );
    const response = responseMock();

    expect(
      service.getSession({ sub: 'google-user-id', email: 'admin@example.com' }),
    ).toEqual({ authenticated: true, email: 'admin@example.com' });
    service.logout(response);

    expect(response.clearCookieMock).toHaveBeenCalledWith(
      authConstants.sessionCookie,
      expect.objectContaining({ httpOnly: true, path: '/' }),
    );
    expect(response.clearCookieMock).toHaveBeenCalledTimes(5);
  });

  it('disables login, session and logout when AUTH_ENABLED=false', async () => {
    const service = new AuthService(
      new ConfigService({ AUTH_ENABLED: 'false' }),
      null,
    );
    const response = responseMock();

    expect(service.getConfig()).toEqual({ enabled: false });
    await expect(
      service.startGoogleLogin('/', response),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(() => service.getSession({ sub: 'sub', email: 'a@b.c' })).toThrow(
      NotFoundException,
    );
    expect(() => service.logout(response)).toThrow(NotFoundException);
  });
});

describe('global API authentication guard', () => {
  const handler = () => undefined;
  const controller = class {};

  function executionContext(request: Partial<Request>): ExecutionContext {
    return {
      switchToHttp: () => ({ getRequest: () => request }),
      getHandler: () => handler,
      getClass: () => controller,
    } as unknown as ExecutionContext;
  }

  it('bypasses every endpoint when disabled', async () => {
    const config = new ConfigService({ AUTH_ENABLED: 'false' });
    const getAllAndOverride = vi.fn();
    const reflector = { getAllAndOverride } as unknown as Reflector;
    const guard = new AuthGuard(config, reflector);
    const request = { method: 'POST' } as Request;

    await expect(guard.canActivate(executionContext(request))).resolves.toBe(
      true,
    );
    expect(getAllAndOverride).not.toHaveBeenCalled();
  });

  describe('authentication HTTP endpoints', () => {
    it('leaves business routes open and auth operations disabled when false', async () => {
      const config = new ConfigService({ AUTH_ENABLED: 'false' });
      const moduleRef = await Test.createTestingModule({
        imports: [
          ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }),
          AuthModule,
        ],
        controllers: [BusinessProbeController],
      })
        .overrideProvider(ConfigService)
        .useValue(config)
        .overrideProvider(GOOGLE_OAUTH_CLIENT)
        .useValue(null)
        .compile();
      const app = moduleRef.createNestApplication();
      app.use(cookieParser());
      await app.init();

      try {
        await request(app.getHttpServer())
          .get('/business')
          .expect(200, { ok: true });
        await request(app.getHttpServer())
          .post('/business')
          .send({})
          .expect(201);
        await request(app.getHttpServer())
          .get('/auth/config')
          .expect(200, { enabled: false });
        await request(app.getHttpServer()).get('/auth/google').expect(404);
        await request(app.getHttpServer()).get('/auth/session').expect(404);
        await request(app.getHttpServer()).post('/auth/logout').expect(404);
      } finally {
        await app.close();
      }
    });

    it('protects business routes, validates sessions and allows same-origin logout when true', async () => {
      const config = enabledConfig();
      const moduleRef = await Test.createTestingModule({
        imports: [
          ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }),
          AuthModule,
        ],
        controllers: [BusinessProbeController],
      })
        .overrideProvider(ConfigService)
        .useValue(config)
        .overrideProvider(GOOGLE_OAUTH_CLIENT)
        .useValue(null)
        .compile();
      const app = moduleRef.createNestApplication();
      app.use(cookieParser());
      await app.init();

      const token = await new SignJWT({ email: 'admin@example.com' })
        .setProtectedHeader({ alg: 'HS256' })
        .setIssuer(authConstants.jwtIssuer)
        .setAudience(authConstants.jwtAudience)
        .setSubject('google-user-id')
        .setExpirationTime('1h')
        .sign(new TextEncoder().encode(jwtSecret));
      const cookie = `${authConstants.sessionCookie}=${token}`;

      try {
        await request(app.getHttpServer())
          .get('/auth/config')
          .expect(200, { enabled: true });
        await request(app.getHttpServer()).get('/business').expect(401);
        await request(app.getHttpServer())
          .get('/business')
          .set('Cookie', cookie)
          .expect(200, { ok: true });
        await request(app.getHttpServer()).get('/auth/session').expect(401);
        await request(app.getHttpServer())
          .get('/auth/session')
          .set('Cookie', cookie)
          .expect(200, { authenticated: true, email: 'admin@example.com' });
        await request(app.getHttpServer())
          .post('/business')
          .set('Cookie', cookie)
          .send({})
          .expect(401);
        await request(app.getHttpServer())
          .post('/business')
          .set('Cookie', cookie)
          .set('Origin', 'http://localhost:5173')
          .send({})
          .expect(201, { created: true });
        await request(app.getHttpServer())
          .post('/auth/logout')
          .set('Origin', 'http://localhost:5173')
          .expect(204);
      } finally {
        await app.close();
      }
    });
  });

  it('rejects a business endpoint without a session when enabled', async () => {
    const guard = new AuthGuard(enabledConfig(), {
      getAllAndOverride: vi.fn().mockReturnValue(false),
    } as unknown as Reflector);
    const request = {
      method: 'GET',
      cookies: {},
      get: vi.fn(),
    } as unknown as Request;

    await expect(
      guard.canActivate(executionContext(request)),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('accepts a valid session and rejects an invalid or expired token', async () => {
    const guard = new AuthGuard(enabledConfig(), {
      getAllAndOverride: vi.fn().mockReturnValue(false),
    } as unknown as Reflector);
    const token = await new SignJWT({ email: 'admin@example.com' })
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuer(authConstants.jwtIssuer)
      .setAudience(authConstants.jwtAudience)
      .setSubject('google-user-id')
      .setExpirationTime('1h')
      .sign(new TextEncoder().encode(jwtSecret));
    const request = {
      method: 'GET',
      cookies: { [authConstants.sessionCookie]: token },
      get: vi.fn(),
    } as unknown as Request & { user?: { sub: string; email: string } };

    await expect(guard.canActivate(executionContext(request))).resolves.toBe(
      true,
    );
    expect(request.user).toEqual({
      sub: 'google-user-id',
      email: 'admin@example.com',
    });

    request.cookies[authConstants.sessionCookie] = 'invalid';
    await expect(
      guard.canActivate(executionContext(request)),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('checks Origin on mutation requests before allowing a public auth route', async () => {
    const getAllAndOverride = vi.fn().mockReturnValue(true);
    const reflector = { getAllAndOverride } as unknown as Reflector;
    const guard = new AuthGuard(enabledConfig(), reflector);
    const request = {
      method: 'POST',
      get: vi.fn((header: string) =>
        header === 'origin' ? 'https://attacker.example' : undefined,
      ),
    } as unknown as Request;

    await expect(
      guard.canActivate(executionContext(request)),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(getAllAndOverride).not.toHaveBeenCalledWith(
      PUBLIC_ROUTE_KEY,
      expect.anything(),
    );
  });

  it('allows a public logout mutation from the configured Admin origin', async () => {
    const guard = new AuthGuard(enabledConfig(), {
      getAllAndOverride: vi.fn().mockReturnValue(true),
    } as unknown as Reflector);
    const request = {
      method: 'POST',
      get: vi.fn((header: string) =>
        header === 'origin' ? 'http://localhost:5173' : undefined,
      ),
    } as unknown as Request;

    await expect(guard.canActivate(executionContext(request))).resolves.toBe(
      true,
    );
  });
});
