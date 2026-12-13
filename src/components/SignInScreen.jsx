import { useState } from 'react';
import { motion } from 'motion/react';
import { Download, KeyRound, Mail, Phone, ShieldCheck, UserPlus, Users } from 'lucide-react';
import LiveSiteQrCard from './LiveSiteQrCard';
import {
  firebaseEmailSignIn,
  firebaseEmailSignUp,
  firebaseGoogleSignIn,
  firebaseResetPassword,
  firebaseSendPhoneOtp,
  isFirebaseConfigured,
} from '../lib/firebase';

export default function SignInScreen({
  accounts = [],
  loading,
  error,
  onClearError,
  onSignInPreset,
  onSignInCustomDemo,
  onSignInFirebase,
  onInstallApp,
}) {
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

  return (
    <div className="min-h-screen bg-[#070B19] text-slate-100 flex flex-col items-center justify-center p-4 overflow-x-hidden">
      <div className="w-full max-w-md glass-card rounded-3xl p-5 sm:p-6 space-y-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <img src="/icon.svg" alt="SAFE YOU logo" className="w-12 h-12 rounded-2xl border border-blue-400/40" />
            <div>
              <h1 className="text-2xl font-bold tracking-tight">
                SAFE <span className="text-blue-400">YOU</span>
              </h1>
              <p className="text-xs text-slate-400">Emergency Coordination PWA</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onInstallApp}
            className="px-3 py-2 rounded-xl bg-blue-600/20 hover:bg-blue-600/35 border border-blue-500/40 text-blue-300 text-xs font-semibold flex items-center gap-1.5 min-h-[40px]"
          >
            <Download className="w-3.5 h-3.5" /> Install
          </button>
        </div>

        <LiveSiteQrCard />

        {/* Two fully separate sections: DEMO ACCOUNT vs REAL ACCOUNT */}
        <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-slate-900 border border-slate-800">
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
        </div>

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
            <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/35 text-xs text-amber-200 font-medium">
              <strong>Shared demo: use fake details.</strong> Demo accounts are isolated from Real accounts and auto-linked to demo responders.
            </div>

            {/* Quick Demo Buttons (Asha, Ravi, Meera, Karan, Priya, Ambulance) */}
            <div className="space-y-2">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5" /> Quick Demo Accounts
              </div>
              {loading ? (
                <div className="space-y-2">
                  {[1, 2, 3].map((n) => (
                    <div key={n} className="h-14 rounded-2xl bg-slate-800/60 animate-pulse" />
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-2">
                  {accounts.map((acc) => (
                    <motion.button
                      key={acc.id}
                      whileTap={{ scale: 0.98 }}
                      type="button"
                      onClick={() => onSignInPreset(acc.id)}
                      className="w-full p-3 rounded-2xl bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 flex items-center justify-between transition text-left"
                    >
                      <div>
                        <div className="font-semibold text-sm text-white">{acc.name}</div>
                        <div className="text-[11px] text-slate-400">{acc.phone}</div>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-full text-[10px] font-semibold uppercase ${
                          acc.role === 'ambulance'
                            ? 'bg-red-500/20 text-red-300 border border-red-500/40'
                            : acc.role === 'responder'
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                              : 'bg-blue-500/20 text-blue-300 border border-blue-500/40'
                        }`}
                      >
                        {acc.role}
                      </span>
                    </motion.button>
                  ))}
                </div>
              )}
            </div>

            {/* Custom Demo Sign-In (any name, User or Responder Primary/Secondary, no password) */}
            <form onSubmit={handleCustomDemoSubmit} className="p-3.5 rounded-2xl bg-slate-900/65 border border-slate-700/70 space-y-3">
              <div className="text-xs font-semibold text-blue-300 flex items-center gap-1.5">
                <UserPlus className="w-3.5 h-3.5" /> Custom Demo Sign-In (No Password)
              </div>
              <input
                type="text"
                value={demoName}
                onChange={(e) => setDemoName(e.target.value)}
                placeholder="Enter any fake name..."
                className="w-full min-h-[48px] px-3 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
              />
              <div className="grid grid-cols-2 gap-2">
                {['user', 'responder'].map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setDemoRole(r)}
                    className={`min-h-[44px] rounded-xl text-xs font-semibold capitalize border ${
                      demoRole === r
                        ? 'bg-blue-600 border-blue-400 text-white'
                        : 'bg-slate-950 border-slate-700 text-slate-300'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
              {demoRole === 'responder' && (
                <div className="grid grid-cols-2 gap-2">
                  {['PRIMARY', 'SECONDARY'].map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setDemoTier(t)}
                      className={`min-h-[40px] rounded-xl text-xs font-semibold border ${
                        demoTier === t
                          ? 'bg-purple-600 border-purple-400 text-white'
                          : 'bg-slate-950 border-slate-700 text-slate-300'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              )}
              <button
                type="submit"
                disabled={demoBusy}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 text-white text-xs font-bold"
              >
                {demoBusy ? 'Starting Demo...' : 'Enter Shared Demo'}
              </button>
            </form>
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
      </div>
    </div>
  );
}
