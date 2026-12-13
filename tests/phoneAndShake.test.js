import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeIndianPhone,
  resetRecaptchaVerifierState,
  sendPhoneOtpWithDependencies,
} from '../src/lib/firebase.js';
import {
  SHAKE_THRESHOLDS,
  computeAccelerationDelta,
  createShakeDetector,
} from '../src/lib/shakeDetector.js';

test('phone sign-in: normalizes Indian phone numbers to +91XXXXXXXXXX', () => {
  assert.equal(normalizeIndianPhone('9876543210'), '+919876543210');
  assert.equal(normalizeIndianPhone('09876543210'), '+919876543210');
  assert.equal(normalizeIndianPhone('919876543210'), '+919876543210');
  assert.equal(normalizeIndianPhone('+91 98765 43210'), '+919876543210');
  assert.throws(() => normalizeIndianPhone('12345'), /valid 10-digit phone number/i);
});

test('phone sign-in: creates RecaptchaVerifier once with (auth, containerId, options) and resets on error', async () => {
  resetRecaptchaVerifierState({ clear: true });

  const mockAuth = { app: 'mock-app' };
  let ctorCalls = 0;
  let resetCalls = 0;
  let lastCtorArgs = null;
  let lastSignInArgs = null;

  class MockRecaptchaVerifier {
    constructor(auth, containerId, options) {
      ctorCalls += 1;
      lastCtorArgs = [auth, containerId, options];
    }
    render() {
      return Promise.resolve(42);
    }
    reset() {
      resetCalls += 1;
    }
    clear() {}
  }

  let shouldFail = true;
  const mockSignInWithPhoneNumber = async (auth, phone, verifier) => {
    lastSignInArgs = [auth, phone, verifier];
    if (shouldFail) {
      throw new Error('auth/too-many-requests');
    }
    return { verificationId: 'ok' };
  };

  await assert.rejects(
    () =>
      sendPhoneOtpWithDependencies({
        auth: mockAuth,
        phoneNumber: '+91 98765 43210',
        recaptchaContainerId: 'firebase-recaptcha-box',
        VerifierCtor: MockRecaptchaVerifier,
        signInFn: mockSignInWithPhoneNumber,
      }),
    /auth\/too-many-requests/
  );

  assert.equal(ctorCalls, 1);
  assert.equal(resetCalls, 1);
  assert.equal(lastCtorArgs[0], mockAuth);
  assert.equal(lastCtorArgs[1], 'firebase-recaptcha-box');
  assert.deepEqual(lastCtorArgs[2], { size: 'normal' });
  assert.equal(lastSignInArgs[0], mockAuth);
  assert.equal(lastSignInArgs[1], '+919876543210');
  assert.ok(lastSignInArgs[2] instanceof MockRecaptchaVerifier);

  shouldFail = false;
  const confirmation = await sendPhoneOtpWithDependencies({
    auth: mockAuth,
    phoneNumber: '9876543210',
    recaptchaContainerId: 'firebase-recaptcha-box',
    VerifierCtor: MockRecaptchaVerifier,
    signInFn: mockSignInWithPhoneNumber,
  });

  // Verifier was reused (created once), and phone was formatted to +91XXXXXXXXXX
  assert.equal(ctorCalls, 1);
  assert.equal(lastSignInArgs[1], '+919876543210');
  assert.deepEqual(confirmation, { verificationId: 'ok' });

  resetRecaptchaVerifierState({ clear: true });
});

test('shake-to-SOS: compares acceleration delta (ignoring gravity), enforces 250ms spacing & 3s window, triggers on 3 moderate shakes', () => {
  // Constant gravity on first reading -> 0; steady phone with gravity -> 0
  assert.equal(computeAccelerationDelta(null, { x: 0, y: 0, z: 9.81 }), 0);
  assert.equal(computeAccelerationDelta({ x: 0, y: 0, z: 9.81 }, { x: 0, y: 0, z: 9.81 }), 0);
  // Moderate shake acceleration change (14 m/s^2)
  const shakeDelta = computeAccelerationDelta({ x: 0, y: 0, z: 9.81 }, { x: 14, y: 0, z: 9.81 });
  assert.equal(shakeDelta, 14);

  const detector = createShakeDetector({
    threshold: SHAKE_THRESHOLDS.medium, // 12
    cooldownMs: 250,
    windowMs: 3000,
    requiredShakes: 3,
  });

  // Walking / gentle bumps below moderate threshold never count
  assert.deepEqual(detector.processReading(4, 100), { count: 0, triggered: false, ignored: false });
  assert.deepEqual(detector.processReading(8, 500), { count: 0, triggered: false, ignored: false });

  // Single moderate shake -> count 1, not triggered
  assert.deepEqual(detector.processReading(shakeDelta, 1000), { count: 1, triggered: false, ignored: false });

  // Further readings within 250ms are ignored
  assert.deepEqual(detector.processReading(18, 1100), { count: 1, triggered: false, ignored: true });
  assert.deepEqual(detector.processReading(18, 1249), { count: 1, triggered: false, ignored: true });

  // Second moderate shake at 1300ms -> count 2
  assert.deepEqual(detector.processReading(13, 1300), { count: 2, triggered: false, ignored: false });

  // If >3000ms pass since first shake (1000 -> 4100), count resets and this counts as 1 of 3
  assert.deepEqual(detector.processReading(13, 4100), { count: 1, triggered: false, ignored: false });

  // Two more moderate shakes >= 250ms apart within 3000ms -> triggers on 3rd!
  assert.deepEqual(detector.processReading(13, 4500), { count: 2, triggered: false, ignored: false });
  assert.deepEqual(detector.processReading(15, 4900), { count: 3, triggered: true, ignored: false });

  // State is reset after trigger
  assert.equal(detector.getState(4950).count, 0);
});
