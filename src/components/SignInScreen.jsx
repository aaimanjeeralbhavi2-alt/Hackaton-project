import { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { KeyRound, Mail, Phone, ShieldCheck, User, UserPlus } from 'lucide-react';
import {
  firebaseEmailSignIn,
  firebaseEmailSignUp,
  firebaseGoogleSignIn,
  firebaseResetPassword,
  firebaseSendPhoneOtp,
  isFirebaseConfigured,
} from '../lib/firebase';

export default function SignInScreen({
  loading,
  error,
  skipAnimations = false,
  onClearError,
  onSignInPreset,
  onSignInCustomDemo,
  onSignInFirebase,
}) {
  const prefersReduced = useReducedMotion();
  const animateIntro = !skipAnimations && !prefersReduced;

  const [section, setSection] = useState('demo'); // 'demo' | 'real'

  // Section A: Custom Demo Account state
  const [demoName, setDemoName] = useState('');
  const [demoRole, setDemoRole] = useState('user');
  const [demoTier, setDemoTier] = useState('PRIMARY');
  const [demoBusy, setDemoBusy] = useState(false);
  const [localError, setLocalError] = useState('');

  // Section B: Real Firebase Account state
  const [realRole, setRealRole] = useState('user');
  const [realMethod, setRealMethod] = useState('email'); // 'email' | 'phone'
  const [emailMode, setEmailMode] = useState('signin'); // 'signin' | 'signup'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpConfirmation, setOtpConfirmation] = useState(null);
  const [realInfo, setRealInfo] = useState('');
  const [realBusy, setRealBusy] = useState(false);

  const switchSection = (next) => {
    setSection(next);
    setLocalError('');
    setRealInfo('');
    if (onClearError) onClearError();
  };

  const handleCustomDemoSubmit = async (e) => {
    e.preventDefault();
    setLocalError('');
    if (demoName.trim().length < 2) {
      setLocalError('Enter a demo name (at least 2 characters).');
      return;
    }
    setDemoBusy(true);
    try {
      await onSignInCustomDemo({ name: demoName.trim(), role: demoRole, tier: demoTier });
    } catch (err) {
      setLocalError(err.message);
    } finally {
      setDemoBusy(false);
    }
  };

  const handleGoogle = async () => {
    setLocalError('');
    setRealInfo('');
    setRealBusy(true);
    try {
      const idToken = await firebaseGoogleSignIn();
      await onSignInFirebase(idToken, realRole);
    } catch (err) {
      setLocalError(err.message);
    } finally {
      setRealBusy(false);
    }
  };

  const handleEmailSubmit = async (e) => {
    e.preventDefault();
    setLocalError('');
    setRealInfo('');
    setRealBusy(true);
    try {
      if (emailMode === 'signup') {
        const res = await firebaseEmailSignUp(email.trim(), password);
        setRealInfo('Verification email sent. Signing you in...');
        await onSignInFirebase(res.idToken, realRole);
      } else {
        const res = await firebaseEmailSignIn(email.trim(), password);
        await onSignInFirebase(res.idToken, realRole);
      }
    } catch (err) {
      setLocalError(err.message);
    } finally {
      setRealBusy(false);
    }
  };

  const handleResetPassword = async () => {
    setLocalError('');
    setRealInfo('');
    if (!email.trim()) {
      setLocalError('Enter your email address first to reset password.');
      return;
    }
    try {
      await firebaseResetPassword(email.trim());
      setRealInfo('Password reset email sent.');
    } catch (err) {
      setLocalError(err.message);
    }
  };

  const handleSendOtp = async (e) => {
    e.preventDefault();
    setLocalError('');
    setRealBusy(true);
    try {
      const confirmation = await firebaseSendPhoneOtp(phone.trim(), 'firebase-recaptcha-box');
      setOtpConfirmation(confirmation);
      setRealInfo('OTP sent. Enter the 6-digit code below.');
    } catch (err) {
      setLocalError(err.message);
    } finally {
      setRealBusy(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    if (!otpConfirmation) return;
    setLocalError('');
    setRealBusy(true);
    try {
      const cred = await otpConfirmation.confirm(otpCode.trim());
      const idToken = await cred.user.getIdToken();
      await onSignInFirebase(idToken, realRole);
    } catch (err) {
      setLocalError(err.message);
    } finally {
      setRealBusy(false);
    }
  };

  const displayError = localError || error;

  const particles = Array.from({ length: 8 }, (_, i) => {
    const angle = (i / 8) * Math.PI * 2;
    return { id: i, x: Math.cos(angle) * 34, y: Math.sin(angle) * 34 };
  });

  return (
    <div className="relative min-h-screen bg-[#070B19] text-slate-100 flex flex-col items-center justify-center p-4 overflow-x-hidden">
      <motion.div
        initial={animateIntro ? { opacity: 0, y: 18 } : false}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: 'easeOut' }}
        className="w-full max-w-md glass-card rounded-3xl p-5 sm:p-6 space-y-5"
      >
        {/* Header with soft glowing particles, self-drawing shield logo, and app name reveal */}
        <div className="flex items-center gap-3.5">
          <div className="relative w-12 h-12 rounded-2xl bg-slate-900/90 border border-blue-400/40 flex items-center justify-center shrink-0 overflow-visible">
            {animateIntro &&
              particles.map((p) => (
                <motion.span
                  key={p.id}
                  initial={{ x: p.x, y: p.y, opacity: 0.85, scale: 0.6 }}
                  animate={{ x: 0, y: 0, opacity: 0, scale: 0.2 }}
                  transition={{ duration: 0.7, ease: 'easeOut' }}
                  className="pointer-events-none absolute w-1.5 h-1.5 rounded-full bg-blue-400 shadow-[0_0_8px_#3B82F6]"
                />
              ))}
            <svg viewBox="0 0 128 128" className="w-9 h-9" fill="none" aria-hidden="true">
              <motion.path
                d="M64 16L24 32V60C24 86.5 41.1 110.8 64 118C86.9 110.8 104 86.5 104 60V32L64 16Z"
                fill="#0F172A"
                stroke="#3B82F6"
                strokeWidth="6"
                strokeLinejoin="round"
                initial={animateIntro ? { pathLength: 0, opacity: 0.4 } : false}
                animate={{ pathLength: 1, opacity: 1 }}
                transition={{ duration: 0.75, ease: 'easeInOut' }}
              />
              <motion.path
                d="M64 36C53.5 36 45 44.5 45 55C45 69.2 64 90 64 90C64 90 83 69.2 83 55C83 44.5 74.5 36 64 36Z"
                fill="#EF4444"
                initial={animateIntro ? { scale: 0, opacity: 0 } : false}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ delay: animateIntro ? 0.5 : 0, duration: 0.35, type: 'spring' }}
              />
              <circle cx="64" cy="55" r="7" fill="#FFFFFF" />
            </svg>
          </div>

          <motion.div
            initial={animateIntro ? { opacity: 0, x: -8 } : false}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: animateIntro ? 0.65 : 0, duration: 0.4 }}
          >
            <h1 className="text-2xl font-bold tracking-tight font-display">
              SAFE <span className="text-blue-400">YOU</span>
            </h1>
            <p className="text-xs text-slate-400">Emergency Coordination PWA</p>
          </motion.div>
        </div>

        {/* Two fully separate sections: DEMO ACCOUNT vs REAL ACCOUNT */}
        <motion.div
          initial={animateIntro ? { opacity: 0, y: 14 } : false}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: animateIntro ? 0.85 : 0, duration: 0.35 }}
          className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-slate-900 border border-slate-800"
        >
          <button
            type="button"
            onClick={() => switchSection('demo')}
            className={`py-2.5 rounded-xl text-xs font-bold transition ${
              section === 'demo'
                ? 'bg-gradient-to-r from-blue-600 to-cyan-500 text-white shadow'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            A) Demo Account
          </button>
          <button
            type="button"
            onClick={() => switchSection('real')}
            className={`py-2.5 rounded-xl text-xs font-bold transition ${
              section === 'real'
                ? 'bg-gradient-to-r from-emerald-600 to-teal-500 text-white shadow'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            B) Real Account
          </button>
        </motion.div>

        {displayError && (
          <div role="alert" className="p-3 rounded-xl bg-red-500/20 border border-red-500/40 text-xs text-red-200">
            {displayError}
          </div>
        )}
        {realInfo && (
          <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-xs text-emerald-200">
            {realInfo}
          </div>
        )}

        {section === 'demo' ? (
          <div className="space-y-4">
            <motion.div
              initial={animateIntro ? { opacity: 0, y: 14 } : false}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: animateIntro ? 1.0 : 0, duration: 0.35 }}
              className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/35 text-xs text-amber-200 font-medium"
            >
              <strong>Shared demo: use fake details.</strong> Demo accounts are isolated from Real accounts and auto-linked to demo responders.
            </motion.div>

            {/* Only ONE quick demo button: Asha (User) */}
            <motion.div
              initial={animateIntro ? { opacity: 0, y: 14 } : false}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: animateIntro ? 1.15 : 0, duration: 0.35 }}
            >
              {loading ? (
                <div className="h-14 rounded-2xl bg-slate-800/60 animate-pulse" />
              ) : (
                <motion.button
                  whileTap={{ scale: 0.97 }}
                  type="button"
                  onClick={() => onSignInPreset('asha')}
                  className="w-full p-3.5 rounded-2xl bg-gradient-to-r from-blue-600/25 to-cyan-500/20 hover:from-blue-600/35 hover:to-cyan-500/30 border border-blue-400/45 flex items-center justify-between transition text-left"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-blue-500/25 flex items-center justify-center">
                      <User className="w-4 h-4 text-blue-300" />
                    </div>
                    <div>
                      <div className="font-semibold text-sm text-white">Asha (User)</div>
                      <div className="text-[11px] text-slate-300">One-tap quick demo sign-in</div>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-full text-[10px] font-semibold uppercase bg-blue-500/25 text-blue-200 border border-blue-400/40">
                    Quick Demo
                  </span>
                </motion.button>
              )}
            </motion.div>

            {/* Type any name demo option with User, Primary Responder and Secondary Responder */}
            <motion.form
              initial={animateIntro ? { opacity: 0, y: 14 } : false}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: animateIntro ? 1.3 : 0, duration: 0.35 }}
              onSubmit={handleCustomDemoSubmit}
              className="p-3.5 rounded-2xl bg-slate-900/65 border border-slate-700/70 space-y-3"
            >
              <div className="text-xs font-semibold text-blue-300 flex items-center gap-1.5">
                <UserPlus className="w-3.5 h-3.5" /> Type Any Name (Demo)
              </div>
              <input
                type="text"
                value={demoName}
                onChange={(e) => setDemoName(e.target.value)}
                placeholder="Enter any fake name..."
                className="w-full min-h-[48px] px-3 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
              />
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'user', label: 'User', role: 'user', tier: 'PRIMARY' },
                  { id: 'resp-p', label: 'Primary Responder', role: 'responder', tier: 'PRIMARY' },
                  { id: 'resp-s', label: 'Secondary Responder', role: 'responder', tier: 'SECONDARY' },
                ].map((opt) => {
                  const selected =
                    demoRole === opt.role && (opt.role === 'user' || demoTier === opt.tier);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setDemoRole(opt.role);
                        setDemoTier(opt.tier);
                      }}
                      className={`min-h-[44px] px-2 py-1.5 rounded-xl text-[11px] font-semibold border leading-tight transition ${
                        selected
                          ? 'bg-blue-600 border-blue-400 text-white'
                          : 'bg-slate-950 border-slate-700 text-slate-300'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
              <button
                type="submit"
                disabled={demoBusy}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 text-white text-xs font-bold"
              >
                {demoBusy ? 'Starting Demo...' : 'Enter Shared Demo'}
              </button>
            </motion.form>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-200 flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                <strong>Private Real Account:</strong> Isolated from all demo accounts. New users see nobody&apos;s location until linked by registered email or phone.
              </span>
            </div>

            {!isFirebaseConfigured ? (
              <div className="p-4 rounded-2xl bg-slate-900/80 border border-slate-700 text-xs text-slate-300 space-y-2">
                <div className="font-semibold text-amber-300">Firebase Config Required</div>
                <p className="text-slate-400">
                  Set <code className="text-slate-200">VITE_FIREBASE_API_KEY</code>, <code className="text-slate-200">VITE_FIREBASE_AUTH_DOMAIN</code>, <code className="text-slate-200">VITE_FIREBASE_PROJECT_ID</code>, <code className="text-slate-200">VITE_FIREBASE_APP_ID</code>, and server <code className="text-slate-200">FIREBASE_PROJECT_ID</code> to enable Google, Email/Password, and Phone OTP sign-in.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  {['user', 'responder'].map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setRealRole(r)}
                      className={`min-h-[42px] rounded-xl text-xs font-semibold capitalize border ${
                        realRole === r
                          ? 'bg-emerald-600 border-emerald-400 text-white'
                          : 'bg-slate-950 border-slate-700 text-slate-300'
                      }`}
                    >
                      Sign in as {r}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  disabled={realBusy}
                  onClick={handleGoogle}
                  className="w-full py-3 rounded-xl bg-white hover:bg-slate-100 text-slate-950 text-xs font-bold flex items-center justify-center gap-2"
                >
                  Continue with Google
                </button>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setRealMethod('email')}
                    className={`py-2 rounded-xl text-xs font-semibold border flex items-center justify-center gap-1.5 ${
                      realMethod === 'email'
                        ? 'bg-slate-800 border-blue-500 text-white'
                        : 'bg-slate-950 border-slate-800 text-slate-400'
                    }`}
                  >
                    <Mail className="w-3.5 h-3.5" /> Email
                  </button>
                  <button
                    type="button"
                    onClick={() => setRealMethod('phone')}
                    className={`py-2 rounded-xl text-xs font-semibold border flex items-center justify-center gap-1.5 ${
                      realMethod === 'phone'
                        ? 'bg-slate-800 border-blue-500 text-white'
                        : 'bg-slate-950 border-slate-800 text-slate-400'
                    }`}
                  >
                    <Phone className="w-3.5 h-3.5" /> Phone OTP
                  </button>
                </div>

                {realMethod === 'email' ? (
                  <form onSubmit={handleEmailSubmit} className="space-y-2.5">
                    <div className="flex gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => setEmailMode('signin')}
                        className={`flex-1 py-2 rounded-lg font-semibold ${
                          emailMode === 'signin' ? 'bg-blue-600 text-white' : 'bg-slate-900 text-slate-400'
                        }`}
                      >
                        Sign In
                      </button>
                      <button
                        type="button"
                        onClick={() => setEmailMode('signup')}
                        className={`flex-1 py-2 rounded-lg font-semibold ${
                          emailMode === 'signup' ? 'bg-blue-600 text-white' : 'bg-slate-900 text-slate-400'
                        }`}
                      >
                        Sign Up
                      </button>
                    </div>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="Email address"
                      className="w-full min-h-[48px] px-3 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
                    />
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Password (6+ characters)"
                      className="w-full min-h-[48px] px-3 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
                    />
                    <button
                      type="submit"
                      disabled={realBusy}
                      className="w-full py-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-500 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                    >
                      <KeyRound className="w-4 h-4" />
                      {emailMode === 'signup' ? 'Create Account & Verify Email' : 'Sign In with Email'}
                    </button>
                    <button
                      type="button"
                      onClick={handleResetPassword}
                      className="w-full text-xs text-blue-400 hover:text-blue-300 min-h-[36px]"
                    >
                      Forgot password? Send reset email
                    </button>
                  </form>
                ) : (
                  <div className="space-y-2.5">
                    <form onSubmit={handleSendOtp} className="space-y-2.5">
                      <input
                        type="tel"
                        required
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+91 98765 43210"
                        className="w-full min-h-[48px] px-3 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
                      />
                      <div id="firebase-recaptcha-box" />
                      <button
                        type="submit"
                        disabled={realBusy}
                        className="w-full py-3 rounded-xl bg-blue-600 text-white text-xs font-bold"
                      >
                        Send Phone OTP
                      </button>
                    </form>
                    {otpConfirmation && (
                      <form onSubmit={handleVerifyOtp} className="space-y-2">
                        <input
                          type="text"
                          required
                          value={otpCode}
                          onChange={(e) => setOtpCode(e.target.value)}
                          placeholder="6-digit OTP code"
                          className="w-full min-h-[48px] px-3 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white font-mono"
                        />
                        <button
                          type="submit"
                          disabled={realBusy}
                          className="w-full py-3 rounded-xl bg-emerald-600 text-white text-xs font-bold"
                        >
                          Verify OTP &amp; Sign In
                        </button>
                      </form>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </motion.div>
    </div>
  );
}
