import { createRemoteJWKSet, jwtVerify } from 'jose';

const FIREBASE_JWKS = createRemoteJWKSet(
  new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com')
);

/**
 * Verifies a Firebase ID token against Google's public JWKS.
 * Requires FIREBASE_PROJECT_ID (or VITE_FIREBASE_PROJECT_ID) to be set.
 */
export async function verifyFirebaseIdToken(idToken, projectId) {
  const pid = projectId || process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID;
  if (!pid) {
    const err = new Error('Firebase Auth is not configured on the server (missing FIREBASE_PROJECT_ID)');
    err.statusCode = 503;
    throw err;
  }
  if (!idToken || typeof idToken !== 'string') {
    const err = new Error('Missing Firebase ID token');
    err.statusCode = 401;
    throw err;
  }

  try {
    const { payload } = await jwtVerify(idToken, FIREBASE_JWKS, {
      issuer: `https://securetoken.google.com/${pid}`,
      audience: pid,
    });
    if (!payload.sub) {
      throw new Error('Token missing subject');
    }
    return {
      uid: payload.sub,
      email: payload.email || null,
      emailVerified: Boolean(payload.email_verified),
      phone: payload.phone_number || null,
      name: payload.name || payload.email || payload.phone_number || 'SAFE YOU User',
    };
  } catch (e) {
    const err = new Error(`Invalid Firebase ID token: ${e.message}`);
    err.statusCode = 401;
    throw err;
  }
}
