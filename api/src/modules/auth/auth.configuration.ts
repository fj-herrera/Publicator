const authRequiredKeys = [
  'GOOGLE_CLIENT_ID',
  'GOOGLE_CLIENT_SECRET',
  'GOOGLE_ALLOWED_EMAIL',
  'GOOGLE_CALLBACK_URL',
  'AUTH_JWT_SECRET',
] as const;

export function validateEnvironment(
  environment: Record<string, unknown>,
): Record<string, unknown> {
  const enabled = environment.AUTH_ENABLED;

  if (enabled !== 'true' && enabled !== 'false') {
    throw new Error('AUTH_ENABLED must be explicitly set to true or false');
  }

  if (enabled === 'false') {
    return environment;
  }

  for (const key of authRequiredKeys) {
    if (typeof environment[key] !== 'string' || !environment[key].trim()) {
      throw new Error(`${key} is required when AUTH_ENABLED=true`);
    }
  }

  const clientId = environment.GOOGLE_CLIENT_ID as string;
  const clientSecret = environment.GOOGLE_CLIENT_SECRET as string;
  const allowedEmail = environment.GOOGLE_ALLOWED_EMAIL as string;
  const callbackUrl = environment.GOOGLE_CALLBACK_URL as string;
  const jwtSecret = environment.AUTH_JWT_SECRET as string;

  if (!clientId.endsWith('.apps.googleusercontent.com')) {
    throw new Error('GOOGLE_CLIENT_ID is not a valid Google OAuth client ID');
  }

  if (!allowedEmail.includes('@')) {
    throw new Error('GOOGLE_ALLOWED_EMAIL must be an email address');
  }

  if (Buffer.byteLength(jwtSecret, 'utf8') < 32) {
    throw new Error('AUTH_JWT_SECRET must contain at least 32 bytes');
  }

  let callback: URL;
  try {
    callback = new URL(callbackUrl);
  } catch {
    throw new Error('GOOGLE_CALLBACK_URL must be an absolute URL');
  }

  const isLocalHttp =
    callback.protocol === 'http:' &&
    ['localhost', '127.0.0.1'].includes(callback.hostname);
  if (callback.protocol !== 'https:' && !isLocalHttp) {
    throw new Error('GOOGLE_CALLBACK_URL must use HTTPS except on localhost');
  }

  if (
    callback.pathname !== '/api/auth/google/callback' ||
    callback.search ||
    callback.hash
  ) {
    throw new Error(
      'GOOGLE_CALLBACK_URL must end in /api/auth/google/callback without query or fragment',
    );
  }

  if (!clientSecret.trim()) {
    throw new Error('GOOGLE_CLIENT_SECRET is required when AUTH_ENABLED=true');
  }

  environment.GOOGLE_ALLOWED_EMAIL = allowedEmail.trim().toLowerCase();
  return environment;
}

export const authConstants = {
  sessionCookie: 'publicator_session',
  stateCookie: 'publicator_oauth_state',
  nonceCookie: 'publicator_oauth_nonce',
  verifierCookie: 'publicator_oauth_verifier',
  returnToCookie: 'publicator_oauth_return_to',
  sessionDurationSeconds: 8 * 60 * 60,
  oauthDurationMilliseconds: 10 * 60 * 1000,
  jwtIssuer: 'publicator-api',
  jwtAudience: 'publicator-admin',
} as const;
