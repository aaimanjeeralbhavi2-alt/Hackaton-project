import { initializeApp, getApps } from 'firebase/app';
import {
  browserLocalPersistence,
  getAuth,
  GoogleAuthProvider,
  RecaptchaVerifier,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  signInWithPopup,
  signOut,
} from 'firebase/auth';

const env = (typeof import.meta !== 'undefined' && import.meta.env) || {};

const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY || '',
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || '',
  projectId: env.VITE_FIREBASE_PROJECT_ID || '',
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET || '',
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: env.VITE_FIREBASE_APP_ID || '',
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.authDomain && firebaseConfig.projectId && firebaseConfig.appId
);

let cachedAuth = null;
let persistencePromise = null;

export function getFirebaseAuth() {
  if (!isFirebaseConfigured) return null;
  if (cachedAuth) return cachedAuth;
  const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
  cachedAuth = getAuth(app);
  persistencePromise = setPersistence(cachedAuth, browserLocalPersistence).catch(() => {});
  return cachedAuth;
}

export async function ensureFirebasePersistence() {
  const auth = getFirebaseAuth();
  if (!auth) return null;
  if (persistencePromise) await persistencePromise;
  return auth;
}

export function onFirebaseAuthChange(callback) {
  const auth = getFirebaseAuth();
  if (!auth) return () => {};
  return onAuthStateChanged(auth, callback);
}

export async function firebaseGoogleSignIn() {
  const auth = await ensureFirebasePersistence();
  if (!auth) throw new Error('Firebase is not configured');
  const provider = new GoogleAuthProvider();
  const cred = await signInWithPopup(auth, provider);
  return cred.user.getIdToken();
}

export async function firebaseEmailSignUp(email, password) {
  const auth = await ensureFirebasePersistence();
  if (!auth) throw new Error('Firebase is not configured');
  const cred = await createUserWithEmailAndPassword(auth, email, password);
  await sendEmailVerification(cred.user).catch(() => {});
  return {
    idToken: await cred.user.getIdToken(),
    emailVerified: cred.user.emailVerified,
  };
}

export async function firebaseEmailSignIn(email, password) {
  const auth = await ensureFirebasePersistence();
  if (!auth) throw new Error('Firebase is not configured');
  const cred = await signInWithEmailAndPassword(auth, email, password);
  return {
    idToken: await cred.user.getIdToken(),
    emailVerified: cred.user.emailVerified,
  };
}

export async function firebaseResetPassword(email) {
  const auth = getFirebaseAuth();
  if (!auth) throw new Error('Firebase is not configured');
  await sendPasswordResetEmail(auth, email);
}

/**
 * Formats an Indian or E.164 phone number to strict +91XXXXXXXXXX / E.164 format.
 */
export function normalizeIndianPhone(raw) {
  const cleaned = String(raw || '').replace(/[\s()-]/g, '');
  if (/^\d{10}$/.test(cleaned)) {
    return `+91${cleaned}`;
  }
  if (/^0\d{10}$/.test(cleaned)) {
    return `+91${cleaned.slice(1)}`;
  }
  if (/^91\d{10}$/.test(cleaned)) {
    return `+${cleaned}`;
  }
  if (/^\+\d{10,15}$/.test(cleaned)) {
    return cleaned;
  }
  throw new Error('Enter a valid 10-digit phone number (e.g. +919876543210).');
}

const recaptchaState = {
  verifier: null,
  containerId: null,
  containerEl: null,
  widgetId: null,
};

export function resetRecaptchaVerifierState({ clear = false } = {}) {
  const v = recaptchaState.verifier;
  if (!v) return;
  try {
    if (clear) {
      if (typeof v.clear === 'function') v.clear();
      recaptchaState.verifier = null;
      recaptchaState.containerId = null;
      recaptchaState.containerEl = null;
      recaptchaState.widgetId = null;
      return;
    }
    if (typeof v.reset === 'function') {
      v.reset();
    } else if (
      recaptchaState.widgetId !== null &&
      typeof globalThis !== 'undefined' &&
      globalThis.grecaptcha?.reset
    ) {
      globalThis.grecaptcha.reset(recaptchaState.widgetId);
    } else if (typeof v.clear === 'function') {
      v.clear();
      recaptchaState.verifier = null;
      recaptchaState.containerId = null;
      recaptchaState.containerEl = null;
      recaptchaState.widgetId = null;
    }
  } catch {
    recaptchaState.verifier = null;
    recaptchaState.containerId = null;
    recaptchaState.containerEl = null;
    recaptchaState.widgetId = null;
  }
}

export function getOrCreateRecaptchaVerifier(
  auth,
  containerId,
  VerifierCtor = RecaptchaVerifier
) {
  const currentEl =
    typeof document !== 'undefined' ? document.getElementById(containerId) : null;

  // If the DOM element was unmounted/remounted (e.g. switching auth tabs), clear stale instance
  if (
    recaptchaState.verifier &&
    (recaptchaState.containerId !== containerId ||
      (recaptchaState.containerEl &&
        currentEl &&
        recaptchaState.containerEl !== currentEl) ||
      (recaptchaState.containerEl && !recaptchaState.containerEl.isConnected))
  ) {
    resetRecaptchaVerifierState({ clear: true });
  }

  if (!recaptchaState.verifier) {
    const verifier = new VerifierCtor(auth, containerId, { size: 'normal' });
    recaptchaState.verifier = verifier;
    recaptchaState.containerId = containerId;
    recaptchaState.containerEl = currentEl;
    if (typeof verifier.render === 'function') {
      Promise.resolve(verifier.render())
        .then((wid) => {
          recaptchaState.widgetId = wid;
        })
        .catch(() => {});
    }
  }

  return recaptchaState.verifier;
}

export async function sendPhoneOtpWithDependencies({
  auth,
  phoneNumber,
  recaptchaContainerId,
  VerifierCtor = RecaptchaVerifier,
  signInFn = signInWithPhoneNumber,
}) {
  if (!auth) throw new Error('Firebase is not configured');
  const formattedPhone = normalizeIndianPhone(phoneNumber);
  const verifier = getOrCreateRecaptchaVerifier(auth, recaptchaContainerId, VerifierCtor);
  try {
    return await signInFn(auth, formattedPhone, verifier);
  } catch (err) {
    resetRecaptchaVerifierState({ clear: false });
    throw err;
  }
}

export async function firebaseSendPhoneOtp(phoneNumber, recaptchaContainerId) {
  const auth = await ensureFirebasePersistence();
  return sendPhoneOtpWithDependencies({
    auth,
    phoneNumber,
    recaptchaContainerId,
  });
}

export async function firebaseSignOut() {
  const auth = getFirebaseAuth();
  if (!auth) return;
  try {
    await signOut(auth);
  } catch {}
}
