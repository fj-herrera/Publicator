import {
  ForbiddenException,
  Injectable,
  BadGatewayException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  CodeChallengeMethod,
  type GenerateAuthUrlOpts,
  type TokenPayload,
} from 'google-auth-library';
import { SignJWT } from 'jose';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import type { Response } from 'express';
import { authConstants } from './auth.configuration.js';

export const GOOGLE_OAUTH_CLIENT = 'GOOGLE_OAUTH_CLIENT';
export type OAuthCookies = Record<string, string | undefined>;

export interface GoogleIdentityClient {
  generateCodeVerifierAsync(): Promise<{
    codeVerifier: string;
    codeChallenge?: string;
  }>;
  generateAuthUrl(options: GenerateAuthUrlOpts): string;
  getToken(options: { code: string; codeVerifier: string }): Promise<{
    tokens: { id_token?: string | null };
  }>;
  verifyIdToken(options: {
    idToken: string;
    audience: string;
  }): Promise<{ getPayload(): TokenPayload | undefined }>;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly config: ConfigService,
    private readonly googleClient: GoogleIdentityClient | null,
  ) {}

  isEnabled(): boolean {
    return this.config.get<string>('AUTH_ENABLED') === 'true';
  }

  getConfig(): { enabled: boolean } {
    return { enabled: this.isEnabled() };
  }

  assertAuthenticationEnabled(): void {
    this.assertEnabled();
  }

  async startGoogleLogin(
    returnTo: string | undefined,
    response: Response,
  ): Promise<string> {
    this.assertEnabled();
    const client = this.requireGoogleClient();
    const state = this.randomValue();
    const nonce = this.randomValue();
    const { codeVerifier, codeChallenge } =
      await client.generateCodeVerifierAsync();

    this.setOAuthCookie(response, authConstants.stateCookie, state);
    this.setOAuthCookie(response, authConstants.nonceCookie, nonce);
    this.setOAuthCookie(response, authConstants.verifierCookie, codeVerifier);
    this.setOAuthCookie(
      response,
      authConstants.returnToCookie,
      this.safeReturnPath(returnTo),
    );

    const authorizationUrl = new URL(
      client.generateAuthUrl({
        access_type: 'online',
        code_challenge_method: CodeChallengeMethod.S256,
        code_challenge: codeChallenge,
        prompt: 'select_account',
        scope: ['openid', 'email'],
        state,
      }),
    );
    authorizationUrl.searchParams.set('nonce', nonce);
    return authorizationUrl.toString();
  }

  async completeGoogleLogin(
    code: string,
    returnedState: string,
    cookies: OAuthCookies,
    response: Response,
  ): Promise<string> {
    this.assertEnabled();
    const state = cookies[authConstants.stateCookie];
    const nonce = cookies[authConstants.nonceCookie];
    const verifier = cookies[authConstants.verifierCookie];
    if (!this.hasValidState(state, returnedState) || !nonce || !verifier) {
      this.clearOAuthCookies(response);
      throw new UnauthorizedException('Invalid OAuth state');
    }

    let tokens: { id_token?: string | null };
    try {
      ({ tokens } = await this.requireGoogleClient().getToken({
        code,
        codeVerifier: verifier,
      }));
    } catch (error) {
      this.clearOAuthCookies(response);
      throw new BadGatewayException('Google token exchange failed', {
        cause: error,
      });
    }
    if (!tokens.id_token) {
      this.clearOAuthCookies(response);
      throw new UnauthorizedException('Google did not return an ID token');
    }

    let ticket: Awaited<ReturnType<GoogleIdentityClient['verifyIdToken']>>;
    try {
      ticket = await this.requireGoogleClient().verifyIdToken({
        idToken: tokens.id_token,
        audience: this.config.getOrThrow<string>('GOOGLE_CLIENT_ID'),
      });
    } catch (error) {
      this.clearOAuthCookies(response);
      throw new BadGatewayException('Google ID token verification failed', {
        cause: error,
      });
    }
    const identity = ticket.getPayload();
    if (
      !identity ||
      !identity.sub ||
      !this.constantTimeEquals(identity.nonce ?? '', nonce) ||
      identity.email_verified !== true ||
      typeof identity.email !== 'string'
    ) {
      this.clearOAuthCookies(response);
      throw new ForbiddenException('Google account could not be verified');
    }

    const email = identity.email.trim().toLowerCase();
    const allowedEmail = this.config
      .getOrThrow<string>('GOOGLE_ALLOWED_EMAIL')
      .trim()
      .toLowerCase();
    if (email !== allowedEmail) {
      this.clearOAuthCookies(response);
      throw new ForbiddenException('Google account is not authorized');
    }

    const token = await new SignJWT({ email })
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuer(authConstants.jwtIssuer)
      .setAudience(authConstants.jwtAudience)
      .setSubject(identity.sub)
      .setIssuedAt()
      .setExpirationTime(`${authConstants.sessionDurationSeconds}s`)
      .sign(this.jwtSecret());

    response.cookie(authConstants.sessionCookie, token, {
      httpOnly: true,
      secure: this.isProduction(),
      sameSite: 'lax',
      path: '/',
      maxAge: authConstants.sessionDurationSeconds * 1000,
    });
    this.clearOAuthCookies(response);

    return this.safeReturnPath(cookies[authConstants.returnToCookie]);
  }

  cancelGoogleLogin(
    returnedState: string,
    cookies: OAuthCookies,
    response: Response,
  ): void {
    this.assertEnabled();
    if (
      !this.hasValidState(cookies[authConstants.stateCookie], returnedState)
    ) {
      this.clearOAuthCookies(response);
      throw new UnauthorizedException('Invalid OAuth state');
    }
    this.clearOAuthCookies(response);
  }

  getSession(user: { sub: string; email: string }): {
    authenticated: true;
    email: string;
  } {
    this.assertEnabled();
    return { authenticated: true, email: user.email };
  }

  logout(response: Response): void {
    this.assertEnabled();
    response.clearCookie(authConstants.sessionCookie, this.cookieOptions());
    this.clearOAuthCookies(response);
  }

  clearOAuthCookies(response: Response): void {
    for (const name of [
      authConstants.stateCookie,
      authConstants.nonceCookie,
      authConstants.verifierCookie,
      authConstants.returnToCookie,
    ]) {
      response.clearCookie(name, this.cookieOptions());
    }
  }

  private assertEnabled(): void {
    if (!this.isEnabled()) {
      throw new NotFoundException('Authentication is disabled');
    }
  }

  private requireGoogleClient(): GoogleIdentityClient {
    if (!this.googleClient) {
      throw new Error('Google OAuth client is not configured');
    }
    return this.googleClient;
  }

  private randomValue(): string {
    return randomBytes(32).toString('base64url');
  }

  private constantTimeEquals(expected: string, actual: string): boolean {
    const a = Buffer.from(expected);
    const b = Buffer.from(actual);
    return a.length === b.length && timingSafeEqual(a, b);
  }

  private hasValidState(expected: string | undefined, actual: string): boolean {
    return !!expected && this.constantTimeEquals(expected, actual);
  }

  private safeReturnPath(value: string | undefined): string {
    if (
      !value ||
      !value.startsWith('/') ||
      value.startsWith('//') ||
      value.includes('\\')
    ) {
      return '/';
    }
    const callback = new URL(
      this.config.getOrThrow<string>('GOOGLE_CALLBACK_URL'),
    );
    const destination = new URL(value, callback);
    return destination.origin === callback.origin
      ? `${destination.pathname}${destination.search}${destination.hash}`
      : '/';
  }

  private cookieOptions() {
    return {
      httpOnly: true,
      secure: this.isProduction(),
      sameSite: 'lax' as const,
      path: '/',
    };
  }

  private setOAuthCookie(
    response: Response,
    name: string,
    value: string,
  ): void {
    response.cookie(name, value, {
      ...this.cookieOptions(),
      maxAge: authConstants.oauthDurationMilliseconds,
    });
  }

  private isProduction(): boolean {
    return this.config.get<string>('NODE_ENV') === 'production';
  }

  private jwtSecret(): Uint8Array {
    return new TextEncoder().encode(
      this.config.getOrThrow<string>('AUTH_JWT_SECRET'),
    );
  }
}
