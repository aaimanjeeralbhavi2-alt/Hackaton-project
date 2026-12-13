import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  RecaptchaVerifier,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  signInWithPopup,
  signOut,
} from 'firebase/auth';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || '',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '',
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.authDomain && firebaseConfig.projectId && firebaseConfig.appId
);

let cachedAuth = null;

export function getFirebaseAuth() {
  if (!isFirebaseConfigured) return null;
  if (cachedAuth) return cachedAuth;
  const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
  cachedAuth = getAuth(app);
  return cachedAuth;
}

export async function firebaseGoogleSignIn() {
  const auth = getFirebaseAuth();
  if (!auth) throw new Error('Firebase is not configured');
  const provider = new GoogleAuthProvider();
  const cred = await signInWithPopup(auth, provider);
  return cred.user.getIdToken();
}

export async function firebaseEmailSignUp(email, password) {
  const auth = getFirebaseAuth();
  if (!auth) throw new Error('Firebase is not configured');
  const cred = await createUserWithEmailAndPassword(auth, email, password);
  await sendEmailVerification(cred.user).catch(() => {});
  return {
    idToken: await cred.user.getIdToken(),
    emailVerified: cred.user.emailVerified,
  };
}

export async function firebaseEmailSignIn(email, password) {
  const auth = getFirebaseAuth();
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

export async function firebaseSendPhoneOtp(phoneNumber, recaptchaContainerId) {
  const auth = getFirebaseAuth();
  if (!auth) throw new Error('Firebase is not configured');
  const verifier = new RecaptchaVerifier(auth, recaptchaContainerId, { size: 'normal' });
  const confirmationResult = await signInWithPhoneNumber(auth, phoneNumber, verifier);
  return confirmationResult;
}

export async function firebaseSignOut() {
  const auth = getFirebaseAuth();
  if (!auth) return;
  try {
    await signOut(auth);
  } catch {}
}
