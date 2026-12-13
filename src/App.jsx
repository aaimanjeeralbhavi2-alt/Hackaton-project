import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  AlertTriangle,
  Battery,
  CheckCircle2,
  Clock,
  CloudSun,
  Compass,
  Download,
  EyeOff,
  FlaskConical,
  History,
  Home,
  Lock,
  LogOut,
  MapPin,
  Moon,
  PhoneCall,
  Radio,
  Settings,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sun,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useSafeguard } from './hooks/useSafeguard';
import { useQuickTriggers } from './hooks/useQuickTriggers';
import { useAccidentDetection } from './hooks/useAccidentDetection';
import { apiRequest, getOfflineQueue, saveOfflineQueue } from './lib/api';
import { formatEta, formatTimeAgo } from './lib/telemetry';
import { LANGUAGES, getStrings } from './lib/i18n';
import { applyTheme, getSavedTheme, saveTheme } from './lib/theme';
import SplashScreen from './components/SplashScreen';
import LiveMap from './components/LiveMap';
import ContactsView from './components/ContactsView';
import OfflineBanner from './components/OfflineBanner';
import JourneyView from './components/JourneyView';
import ResponderView from './components/ResponderView';
import DemoControlPanel from './components/DemoControlPanel';
import QuickCallBar from './components/QuickCallBar';
import SensorDemoPanel from './components/SensorDemoPanel';
import SignInScreen from './components/SignInScreen';
import IncidentReplay from './components/IncidentReplay';
import SirenToggle from './components/SirenToggle';
import { ActionButton, SpringToggle } from './components/ActionButton';
import {
  AlertStatusProgression,
  AlertTimeline,
  EscalationCountdown,
  GpsRadarSweep,
  SuccessTick,
  WhoCanSeePanel,
  WhoSawMyLocationLog,
} from './components/StatusAnimations';
import { AreYouOkOverlay, BystanderOfflineScreen } from './components/AccidentOverlays';
import {
  FakeCallOverlay,
  HoldUntilSafeButton,
  OnboardingModal,
  ResolvePinModal,
} from './components/ProModals';

export default function App() {
  const sg = useSafeguard();
  const isSosShortcut = useMemo(() => {
    try {
      return new URLSearchParams(window.location.search).get('action') === 'sos';
    } catch {
      return false;
    }
  }, []);
  const [signInOutro, setSignInOutro] = useState(false);
  const outroTimerRef = useRef(null);

  const [showSplash, setShowSplash] = useState(() => {
    try {
      const sos = new URLSearchParams(window.location.search).get('action') === 'sos';
      if (sos) return false;
      return !sessionStorage.getItem('safeguard_intro_seen_v1');
    } catch {
      return false;
    }
  });
  const [installPromptEvent, setInstallPromptEvent] = useState(null);
  const [toastMsg, setToastMsg] = useState('');
  const [lang, setLang] = useState('en');
  const t = getStrings(lang);
  const [theme, setTheme] = useState(() => applyTheme(getSavedTheme()));
  const handleSelectTheme = (next) => {
    const valid = applyTheme(next);
    setTheme(valid);
    saveTheme(valid);
  };
  const [tab, setTab] = useState('home');
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [fakeCallActive, setFakeCallActive] = useState(false);
  const [fakeCallDelaySec, setFakeCallDelaySec] = useState(0);
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [newPin, setNewPin] = useState('1234');
  const [newDuressPin, setNewDuressPin] = useState('9999');
  const [bloodGroup, setBloodGroup] = useState('');
  const [medicalNotes, setMedicalNotes] = useState('');
  const [settingsMsg, setSettingsMsg] = useState('');

  // Possible accident 15s countdown + no-internet bystander screen
  const [accidentState, setAccidentState] = useState(null); // { secondsLeft, clientAlertId, serverAlertId }
  const [bystanderActive, setBystanderActive] = useState(false);
  const accidentTimerRef = useRef(null);

  const account = sg.snapshot?.account || sg.session?.account || null;
  const isResponder = account?.role === 'responder' || account?.role === 'ambulance';

  const showToast = useCallback((msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3000);
  }, []);

  // Capture PWA install prompt
  useEffect(() => {
    const handler = (e) => {
      e.preventDefault();
      setInstallPromptEvent(e);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const handleInstallApp = async () => {
    if (!installPromptEvent) {
      showToast('Use your browser menu ("Add to Home Screen" / "Install app") to install SAFE YOU.');
      return;
    }
    installPromptEvent.prompt();
    const choice = await installPromptEvent.userChoice;
    if (choice?.outcome === 'accepted') {
      showToast('SAFE YOU installed!');
      setInstallPromptEvent(null);
    }
  };

  useEffect(() => {
    if (account) {
      setBloodGroup(account.bloodGroup || '');
      setMedicalNotes(account.medicalNotes || '');
    }
  }, [account?.id, account?.bloodGroup, account?.medicalNotes]);

  const handleAccidentDetected = useCallback(async () => {
    if (!sg.session?.token || accidentState || sg.myActiveAlert) return;
    const clientAlertId = `acc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const countdownDeadlineAt = Date.now() + 15000;
    let serverAlertId = null;

    // Immediately send pending alert + deadline to server so it still fires if phone dies/disconnects
    try {
      const res = await apiRequest('/api/alerts', {
        method: 'POST',
        token: sg.session.token,
        simulateOffline: sg.simulateOffline,
        body: {
          clientAlertId,
          status: 'countdown',
          countdownDeadlineAt,
          possibleAccident: true,
          reason: 'Possible accident, user not responding',
          location: sg.lastValidLocation,
          battery: sg.battery,
          weather: sg.weather,
          source: 'accident_detection',
        },
      });
      serverAlertId = res.alert?.id || null;
    } catch {
      // Offline: server unreachable, will queue on expiry & show Bystander Screen
    }

    let left = 15;
    setAccidentState({ secondsLeft: left, clientAlertId, serverAlertId });
    if (accidentTimerRef.current) clearInterval(accidentTimerRef.current);
    accidentTimerRef.current = setInterval(async () => {
      left -= 1;
      if (left <= 0) {
        clearInterval(accidentTimerRef.current);
        accidentTimerRef.current = null;
        setAccidentState(null);

        if (sg.isOffline || !serverAlertId) {
          // Queue offline without duplicates + show Bystander Screen with alarm
          const existing = getOfflineQueue(sg.session.account.id);
          if (!existing.some((q) => q.clientAlertId === clientAlertId)) {
            const nextQ = [
              {
                clientAlertId,
                location: sg.lastValidLocation,
                battery: sg.battery,
                weather: sg.weather,
                possibleAccident: true,
                reason: 'Possible accident, user not responding',
                source: 'accident_detection',
                createdAt: Date.now(),
                smsStatus: 'Prepared, not sent',
              },
              ...existing,
            ];
            saveOfflineQueue(sg.session.account.id, nextQ);
          }
          setBystanderActive(true);
        } else {
          try {
            await apiRequest(`/api/alerts/${serverAlertId}/activate`, {
              method: 'POST',
              token: sg.session.token,
              simulateOffline: sg.simulateOffline,
            });
            await sg.refreshSnapshot();
          } catch {
            setBystanderActive(true);
          }
        }
      } else {
        setAccidentState((prev) => (prev ? { ...prev, secondsLeft: left } : null));
      }
    }, 1000);
  }, [sg, accidentState]);

  const handleAccidentImOk = useCallback(async () => {
    if (accidentTimerRef.current) {
      clearInterval(accidentTimerRef.current);
      accidentTimerRef.current = null;
    }
    const pending = accidentState;
    setAccidentState(null);
    if (pending?.serverAlertId && sg.session?.token) {
      try {
        await apiRequest(`/api/alerts/${pending.serverAlertId}/cancel`, {
          method: 'POST',
          token: sg.session.token,
          simulateOffline: sg.simulateOffline,
        });
        await sg.refreshSnapshot();
      } catch {}
    }
  }, [accidentState, sg]);

  const accidentDetection = useAccidentDetection({
    enabledForUser: Boolean(account && !isResponder && !sg.myActiveAlert),
    location: sg.lastValidLocation,
    weather: sg.weather,
    onImpactAndStillness: handleAccidentDetected,
  });

  // Never show intro during an active alert, accident check, or incoming responder alert
  useEffect(() => {
    const hasOpenAlert = Boolean(
      sg.myActiveAlert ||
        accidentState ||
        sg.snapshot?.alerts?.some((a) => a.status !== 'resolved' && a.status !== 'cancelled')
    );
    if (showSplash && hasOpenAlert) {
      setShowSplash(false);
    }
    if (signInOutro && hasOpenAlert) {
      setSignInOutro(false);
    }
  }, [showSplash, signInOutro, sg.myActiveAlert, accidentState, sg.snapshot?.alerts]);

  const triggerSignInOutro = useCallback(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (isSosShortcut || prefersReduced) return;
    if (outroTimerRef.current) clearTimeout(outroTimerRef.current);
    setSignInOutro(true);
    outroTimerRef.current = setTimeout(() => {
      setSignInOutro(false);
      outroTimerRef.current = null;
    }, 780);
  }, [isSosShortcut]);

  const handleSignInPreset = async (id) => {
    const res = await sg.signIn(id);
    if (res) triggerSignInOutro();
    return res;
  };

  const handleSignInCustomDemo = async (payload) => {
    const res = await sg.signInCustomDemo(payload);
    if (res) triggerSignInOutro();
    return res;
  };

  const handleSignInFirebase = async (idToken, role) => {
    const res = await sg.signInFirebase(idToken, role);
    if (res) triggerSignInOutro();
    return res;
  };

  const quickTriggers = useQuickTriggers({
    enabledForUser: Boolean(account && !isResponder && !sg.myActiveAlert),
    onTriggerSos: (opts) => sg.startSosCountdown(opts),
  });

  // Handle PWA manifest shortcut "/?action=sos" (bypasses intro & starts 5s countdown once signed in)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('action') === 'sos' && account && !isResponder && !sg.myActiveAlert && !sg.countdown) {
      sg.startSosCountdown({ source: 'pwa_shortcut' });
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, [account?.id, isResponder, sg.myActiveAlert, sg.countdown]);

  // Open onboarding once for user accounts that haven't completed it
  useEffect(() => {
    if (account && account.role === 'user' && account.onboardingDone === false) {
      setOnboardingOpen(true);
    }
  }, [account?.id, account?.role, account?.onboardingDone]);

  // Switch default tab when signing in as responder
  useEffect(() => {
    if (isResponder) setTab('responder');
    else setTab('home');
  }, [isResponder]);

  const finishSplash = () => {
    setShowSplash(false);
    try {
      sessionStorage.setItem('safeguard_intro_seen_v1', '1');
    } catch {}
  };

  const completeOnboarding = async () => {
    setOnboardingOpen(false);
    if (sg.session?.token) {
      try {
        await apiRequest('/api/account/settings', {
          method: 'PATCH',
          token: sg.session.token,
          simulateOffline: sg.simulateOffline,
          body: { onboardingDone: true },
        });
        sg.refreshSnapshot();
      } catch {}
    }
  };

  const scheduleFakeCall = (delaySec = 0) => {
    if (delaySec <= 0) {
      setFakeCallActive(true);
      return;
    }
    setFakeCallDelaySec(delaySec);
    setTimeout(() => {
      setFakeCallDelaySec(0);
      setFakeCallActive(true);
    }, delaySec * 1000);
  };

  const savePins = async (e) => {
    e.preventDefault();
    setSettingsMsg('');
    try {
      await apiRequest('/api/account/settings', {
        method: 'PATCH',
        token: sg.session.token,
        simulateOffline: sg.simulateOffline,
        body: { pin: newPin, duressPin: newDuressPin, bloodGroup, medicalNotes },
      });
      await sg.refreshSnapshot();
      setSettingsMsg('Safety PIN, Duress PIN & Medical Info updated.');
    } catch (err) {
      setSettingsMsg(err.message);
    }
  };

  // Readiness checklist (5B.7)
  const readiness = useMemo(() => {
    const contactsCount = sg.snapshot?.contacts?.length || 0;
    const hasPin = Boolean(account?.hasPin);
    const hasGps = sg.gpsPermission === 'granted' || sg.gpsMode === 'simulated';
    const hasTestRun = Boolean(
      sg.snapshot?.history?.some((h) => h.type === 'test_sos')
    );
    return { contactsCount, hasPin, hasGps, hasTestRun };
  }, [sg.snapshot?.contacts, sg.snapshot?.history, account?.hasPin, sg.gpsPermission, sg.gpsMode]);

  if (!sg.session) {
    return (
      <>
        {showSplash && <SplashScreen onDone={finishSplash} />}
        <SignInScreen
          loading={sg.loading}
          error={sg.error}
          skipAnimations={isSosShortcut || Boolean(sg.myActiveAlert)}
          onClearError={() => sg.setError(null)}
          onSignInPreset={handleSignInPreset}
          onSignInCustomDemo={handleSignInCustomDemo}
          onSignInFirebase={handleSignInFirebase}
        />
      </>
    );
  }

  const navItems = isResponder
    ? [
        { id: 'responder', label: 'Alerts', icon: Radio },
        { id: 'history', label: 'History', icon: History },
        { id: 'demo', label: 'Demo', icon: Sliders },
      ]
    : [
        { id: 'home', label: 'Home', icon: Home },
        { id: 'map', label: 'Location', icon: MapPin },
        { id: 'journey', label: 'Journey', icon: Compass },
        { id: 'contacts', label: 'Contacts', icon: Users },
        { id: 'history', label: 'History', icon: History },
        { id: 'settings', label: 'Settings', icon: Settings },
      ];

  const myContacts = sg.snapshot?.contacts || [];
  const activeAlert = sg.myActiveAlert;

  // 5B.3 Silent SOS plain screen when activeAlert?.isSilent
  const isSilentActive = Boolean(activeAlert?.isSilent);

  return (
    <div className="min-h-screen bg-[#070B19] text-slate-100 flex flex-col md:flex-row">
      {showSplash && <SplashScreen onDone={finishSplash} />}
      <AnimatePresence>
        {signInOutro && (
          <motion.div
            key="signin-outro"
            aria-hidden="true"
            initial={{ opacity: 1, scale: 1 }}
            animate={{ opacity: [1, 1, 0], scale: [1, 1.02, 1.28] }}
            transition={{ duration: 0.78, times: [0, 0.65, 1], ease: [0.22, 1, 0.36, 1] }}
            className="fixed inset-0 z-50 pointer-events-none flex items-center justify-center bg-[#070B19]/92 backdrop-blur-sm overflow-hidden"
          >
            {/* Card shrinking into the shield */}
            <motion.div
              initial={{ scale: 1, opacity: 0.95 }}
              animate={{ scale: 0.2, opacity: 0 }}
              transition={{ duration: 0.26, ease: [0.4, 0, 0.2, 1] }}
              className="absolute w-72 h-44 rounded-3xl border border-slate-700/70 bg-slate-900/95 shadow-2xl"
            />
            {/* Shield + blue light sweep */}
            <motion.div
              initial={{ scale: 0.65, opacity: 0 }}
              animate={{ scale: [0.65, 1.06, 1], opacity: [0, 1, 1] }}
              transition={{ duration: 0.42, delay: 0.14, ease: [0.22, 1, 0.36, 1] }}
              className="relative w-24 h-24 rounded-3xl bg-slate-900/90 border border-blue-400/40 flex items-center justify-center shadow-2xl shadow-blue-500/30 overflow-hidden"
            >
              <svg viewBox="0 0 64 64" className="w-16 h-16" fill="none">
                <defs>
                  <linearGradient id="outro-shield" x1="8" y1="6" x2="56" y2="58" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#3B82F6" />
                    <stop offset="100%" stopColor="#1D4ED8" />
                  </linearGradient>
                </defs>
                <path
                  d="M32 4L8 14v16c0 15.2 10.2 28.4 24 32 13.8-3.6 24-16.8 24-32V14L32 4z"
                  fill="url(#outro-shield)"
                />
                <path
                  d="M32 17c-5.5 0-10 4.4-10 9.9 0 7.4 10 18.1 10 18.1s10-10.7 10-18.1C42 21.4 37.5 17 32 17z"
                  fill="#EF4444"
                  stroke="#FFFFFF"
                  strokeWidth="2"
                />
                <circle cx="32" cy="27" r="3.5" fill="#FFFFFF" />
              </svg>
              {/* Blue light sweep */}
              <motion.div
                initial={{ x: '-130%' }}
                animate={{ x: '150%' }}
                transition={{ duration: 0.36, delay: 0.24, ease: 'easeInOut' }}
                className="absolute inset-y-0 w-10 bg-gradient-to-r from-transparent via-sky-300/75 to-transparent -skew-x-12"
              />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Toast feedback */}
      <AnimatePresence>
        {toastMsg && (
          <motion.div
            initial={{ opacity: 0, y: -16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -16 }}
            className="fixed top-4 right-4 z-50 px-4 py-3 rounded-2xl bg-slate-900/95 border border-emerald-500/50 text-xs font-semibold text-emerald-200 shadow-xl flex items-center gap-2"
          >
            <SuccessTick size={22} />
            <span>{toastMsg}</span>
          </motion.div>
        )}
      </AnimatePresence>
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 border-r border-slate-800 bg-slate-950/70 p-4 justify-between">
        <div className="space-y-6">
          <div className="flex items-center gap-2.5 px-2">
            <img src="/icon.svg" alt="SAFE YOU" className="w-8 h-8 rounded-xl shrink-0" />
            <div>
              <div className="font-bold text-lg leading-none font-display">
                SAFE <span className="text-blue-400">YOU</span>
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">{account?.name}</div>
            </div>
          </div>

          <nav className="space-y-1" aria-label="Primary navigation">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`w-full flex items-center gap-3 px-3.5 py-3 rounded-xl text-sm font-medium transition ${
                    active
                      ? 'bg-blue-600/20 text-blue-300 border border-blue-500/40'
                      : 'text-slate-400 hover:text-white hover:bg-slate-900'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <button
          type="button"
          onClick={sg.signOut}
          className="w-full flex items-center gap-2.5 px-3.5 py-3 rounded-xl text-sm text-slate-400 hover:text-red-300 hover:bg-slate-900"
        >
          <LogOut className="w-4 h-4" />
          Switch Account
        </button>
      </aside>

      {/* Main Content */}
      <div className="flex-1 md:pl-64 pb-24 md:pb-8">
        {/* Top Status Header */}
        <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#070B19]/90 backdrop-blur-md px-4 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <img src="/icon.svg" alt="SAFE YOU" className="w-6 h-6 rounded-lg md:hidden shrink-0" />
            <div className="truncate">
              <div className="text-sm font-semibold truncate">{account?.name}</div>
              <div className="text-[11px] text-slate-400 uppercase">{account?.role}</div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {!isResponder && (
              <div className="flex items-center rounded-xl bg-slate-900 border border-slate-700 p-0.5">
                {LANGUAGES.map((l) => (
                  <button
                    key={l.code}
                    type="button"
                    onClick={() => setLang(l.code)}
                    className={`px-2 py-1 rounded-lg text-[11px] font-semibold min-h-[32px] ${
                      lang === l.code ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
            )}

            <span
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                sg.isOffline
                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                  : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
              }`}
            >
              {sg.isOffline ? <WifiOff className="w-3.5 h-3.5" /> : <Wifi className="w-3.5 h-3.5" />}
              {sg.isOffline ? 'Offline' : 'Live'}
            </span>

            <button
              type="button"
              onClick={sg.signOut}
              aria-label="Switch account"
              className="md:hidden px-3 py-2 rounded-xl bg-slate-800 text-xs text-slate-300 min-h-[40px]"
            >
              Switch
            </button>
          </div>
        </header>

        <main className="max-w-4xl mx-auto p-4 space-y-4">
          {/* 5C: Always show whether location is being shared, with whom, and a way to stop */}
          {!isResponder && (
            <div
              className={`rounded-2xl px-4 py-3 border flex flex-wrap items-center justify-between gap-2 text-xs ${
                activeAlert?.sharingActive
                  ? isSilentActive
                    ? 'bg-slate-900 border-slate-700 text-slate-300'
                    : 'bg-red-950/60 border-red-500/50 text-red-100'
                  : sg.myActiveJourney
                    ? 'bg-blue-950/50 border-blue-500/40 text-blue-100'
                    : 'bg-slate-900/60 border-slate-800 text-slate-400'
              }`}
            >
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 shrink-0" />
                {activeAlert?.sharingActive ? (
                  isSilentActive ? (
                    <span>Background sync active (Silent mode)</span>
                  ) : (
                    <span>
                      <strong>LIVE LOCATION SHARED</strong> with{' '}
                      {activeAlert.escalatedAt ? 'Primary & Secondary' : 'Primary'} trusted contacts
                    </span>
                  )
                ) : sg.myActiveJourney ? (
                  <span>
                    Journey monitoring active for <strong>{sg.myActiveJourney.destination}</strong>
                  </span>
                ) : (
                  <span>Location is private (not shared until SOS or Journey starts)</span>
                )}
              </div>

              {activeAlert?.sharingActive && (
                <button
                  type="button"
                  onClick={() => sg.stopSharing(activeAlert.id)}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-semibold min-h-[36px]"
                >
                  Stop Sharing
                </button>
              )}
            </div>
          )}

          {/* E1 Offline Safety Mode Banner */}
          {!isResponder && (
            <OfflineBanner
              isOffline={sg.isOffline}
              userName={account?.name}
              lastValidLocation={sg.lastValidLocation}
              contacts={myContacts}
              offlineQueue={sg.offlineQueue}
              onUpdateSmsStatus={sg.updateOfflineSmsStatus}
            />
          )}

          {/* GPS Permission Denied / Lost Banner */}
          {!isResponder && (sg.gpsStatus === 'denied' || sg.gpsStatus === 'lost') && (
            <div className="rounded-2xl p-3.5 bg-amber-500/15 border border-amber-500/40 text-xs text-amber-200 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                <span>
                  {sg.gpsStatus === 'denied'
                    ? 'GPS permission denied. Using last valid coordinates or switch to Hubballi Simulated Route.'
                    : 'GPS signal lost. Retaining last known valid coordinates.'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  sg.setGpsMode('simulated');
                  sg.setSimulateGpsLoss(false);
                }}
                className="px-3 py-1.5 rounded-lg bg-amber-600 text-white font-semibold min-h-[36px]"
              >
                Use Simulated Route
              </button>
            </div>
          )}

          {/* 5-Second Countdown Overlay (F1) */}
          <AnimatePresence>
            {sg.countdown && (
              <motion.div
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#070B19]/95 p-6 text-center"
              >
                {sg.countdown.options?.isSilent ? (
                  <div className="space-y-4 max-w-xs">
                    <div className="text-sm text-slate-400">Preparing discreet check...</div>
                    <div className="text-4xl font-mono text-slate-200">{sg.countdown.secondsLeft}</div>
                    <button
                      type="button"
                      onClick={sg.cancelSosCountdown}
                      className="w-full py-4 rounded-2xl bg-slate-800 text-white font-semibold"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <div className="space-y-6 max-w-sm w-full">
                    <div className="text-sm font-semibold uppercase tracking-widest text-red-400">
                      {sg.countdown.options?.isTest ? t.testCountdown : t.emergencyCountdown}
                    </div>
                    <div className="w-36 h-36 mx-auto rounded-full bg-red-600/20 border-4 border-red-500 flex items-center justify-center text-6xl font-bold font-mono text-white shadow-[0_0_50px_rgba(239,68,68,0.45)]">
                      {sg.countdown.secondsLeft}
                    </div>
                    <p className="text-sm text-slate-300">
                      {t.nothingSentYet}
                    </p>
                    <button
                      type="button"
                      onClick={sg.cancelSosCountdown}
                      className="w-full py-5 rounded-2xl bg-slate-100 hover:bg-white text-slate-950 text-xl font-bold shadow-xl"
                    >
                      {t.cancelSos}
                    </button>
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>

          {/* --- USER TABS --- */}
          <AnimatePresence mode="wait">
          <motion.div
            key={tab}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            className="space-y-4"
          >
          {!isResponder && tab === 'home' && (
            <div className="space-y-5">
              {/* Active Alert Card (or plain Silent SOS card) */}
              {activeAlert && (
                <div
                  className={`rounded-3xl p-5 space-y-4 ${
                    isSilentActive ? 'glass-card' : 'glass-card-danger'
                  }`}
                >
                  {isSilentActive ? (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-medium text-slate-300 flex items-center gap-2">
                          <EyeOff className="w-4 h-4 text-slate-400" />
                          Weather &amp; Transit Sync
                        </span>
                        <span className="text-xs text-slate-500">Active</span>
                      </div>
                      <p className="text-xs text-slate-400">
                        Discreet Silent SOS is active and sharing telemetry with your trusted responders.
                      </p>
                      <button
                        type="button"
                        onClick={() => setPinModalOpen(true)}
                        className="w-full py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-sm font-semibold"
                      >
                        End Discreet Mode (PIN)
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <ShieldAlert className="w-6 h-6 text-red-400 animate-pulse" />
                          <div>
                            <h2 className="text-lg font-bold text-white">
                              {activeAlert.isTest ? t.testActive : t.sosActive}
                            </h2>
                            <div className="text-xs text-red-200">
                              {t.statusLabel}: <strong className="uppercase">{activeAlert.status}</strong>
                              {activeAlert.escalatedAt && ' • ESCALATED TO SECONDARY'}
                            </div>
                          </div>
                        </div>

                        {activeAlert.isTest && (
                          <span className="px-2.5 py-1 rounded-full bg-cyan-500/20 text-cyan-200 border border-cyan-400/40 text-xs font-bold">
                            TEST MODE (NO ESCALATION)
                          </span>
                        )}
                      </div>

                      <AlertStatusProgression status={activeAlert.status} />

                      <EscalationCountdown
                        deadlineAt={activeAlert.escalationDeadlineAt}
                        escalatedAt={activeAlert.escalatedAt}
                        isTest={activeAlert.isTest}
                        status={activeAlert.status}
                      />

                      {/* Responder statuses with distance & ETA estimate */}
                      <div className="space-y-2">
                        <div className="text-xs font-semibold text-slate-200">{t.responderStatus}</div>
                        {activeAlert.responderStatuses?.length ? (
                          activeAlert.responderStatuses.map((r) => (
                            <div
                              key={r.responderId}
                              className="flex items-center justify-between p-2.5 rounded-xl bg-slate-950/60 border border-slate-700/60 text-xs"
                            >
                              <div>
                                <span className="font-semibold text-white">{r.name}</span>{' '}
                                <span className="text-slate-400">({r.tier})</span>
                              </div>
                              <div className="text-right">
                                <span className="uppercase font-bold text-blue-300">{r.status}</span>
                                {r.distanceMeters !== null && (
                                  <div className="text-[11px] text-slate-400">
                                    {r.distanceMeters}m • {formatEta(r.etaSeconds)}
                                  </div>
                                )}
                              </div>
                            </div>
                          ))
                        ) : (
                          <div className="text-xs text-amber-200">
                            No trusted responders assigned to this account.
                          </div>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {activeAlert.sharingActive && (
                          <button
                            type="button"
                            onClick={() => sg.stopSharing(activeAlert.id)}
                            className="py-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-sm font-semibold"
                          >
                            {t.stopSharing}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setPinModalOpen(true)}
                          className="py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold flex items-center justify-center gap-2"
                        >
                          <CheckCircle2 className="w-4 h-4" /> {t.imSafe}
                        </button>
                      </div>

                      <SirenToggle active={Boolean(activeAlert)} isSilent={isSilentActive} />

                      <QuickCallBar
                        contacts={myContacts}
                        demoMode={Boolean(sg.snapshot?.config?.demoMode)}
                      />

                      {activeAlert.simulatedDispatch?.length > 0 && (
                        <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-700/70 space-y-1 text-xs">
                          <div className="font-semibold text-amber-300">Simulated Emergency Dispatch</div>
                          {activeAlert.simulatedDispatch.map((d, i) => (
                            <div key={i} className="flex items-center justify-between text-slate-300">
                              <span>{d.service}</span>
                              <span className="text-[11px] text-amber-200">
                                {d.status} • {new Date(d.timestamp).toLocaleTimeString()}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}

                      <AlertTimeline events={activeAlert.events} />
                      <WhoSawMyLocationLog log={activeAlert.locationAccessLog} />
                    </>
                  )}
                </div>
              )}

              {/* Primary SOS Button */}
              {!activeAlert && (
                <div className="glass-card rounded-3xl p-6 flex flex-col items-center text-center space-y-5">
                  {myContacts.length === 0 && (
                    <div className="w-full p-3 rounded-xl bg-amber-500/15 border border-amber-500/40 text-xs text-amber-200">
                      Warning: No trusted contacts assigned yet. SOS will still record an alert, but nobody is assigned to receive it.
                    </div>
                  )}

                  <div className="relative flex items-center justify-center py-3">
                    <motion.div
                      animate={{ scale: [1, 1.24, 1], opacity: [0.45, 0.08, 0.45] }}
                      transition={{ duration: 2.2, repeat: Infinity }}
                      className="absolute w-48 h-48 rounded-full bg-gradient-to-r from-red-500/35 to-pink-500/35"
                    />
                    <motion.div
                      animate={{ scale: [1.05, 1.36, 1.05], opacity: [0.25, 0.04, 0.25] }}
                      transition={{ duration: 2.8, repeat: Infinity, delay: 0.4 }}
                      className="absolute w-48 h-48 rounded-full border border-rose-400/35"
                    />
                    <motion.button
                      whileTap={{ scale: 0.94 }}
                      type="button"
                      onClick={() => sg.startSosCountdown({ isTest: false, isSilent: false })}
                      aria-label="Trigger Emergency SOS"
                      className="relative w-44 h-44 rounded-full bg-gradient-to-br from-red-500 via-rose-500 to-pink-600 hover:brightness-110 transition shadow-[0_0_50px_rgba(244,63,94,0.55)] border-4 border-rose-200/45 flex flex-col items-center justify-center text-white"
                    >
                      <span className="text-4xl font-black tracking-wider font-display">{t.sos}</span>
                      <span className="text-xs font-medium text-rose-100 mt-1">{t.tapForCountdown}</span>
                    </motion.button>
                  </div>

                  {/* Pro Actions Row */}
                  <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <HoldUntilSafeButton
                      onTriggerSos={(opts) => sg.dispatchSosNow(opts)}
                      expectedPin="1234"
                    />

                    <ActionButton
                      variant="location"
                      icon={EyeOff}
                      label="Silent SOS (Discreet)"
                      onClick={() => sg.startSosCountdown({ isSilent: true })}
                    />
                  </div>

                  <div className="w-full grid grid-cols-2 gap-2.5">
                    <ActionButton
                      variant="amber"
                      icon={PhoneCall}
                      label={fakeCallDelaySec ? `Fake Call (${fakeCallDelaySec}s)` : 'Fake Call Now'}
                      onClick={() => scheduleFakeCall(0)}
                    />

                    <ActionButton
                      variant="journey"
                      icon={FlaskConical}
                      label="Test Mode SOS"
                      onClick={() => sg.startSosCountdown({ isTest: true })}
                    />
                  </div>

                  {/* 5D Quick Trigger: Triple-Tap SOS Zone */}
                  <button
                    type="button"
                    onClick={quickTriggers.handleSosZoneTap}
                    className="w-full py-3 px-4 rounded-2xl bg-slate-900/60 hover:bg-slate-800/80 border border-dashed border-red-500/40 text-xs text-slate-300 flex items-center justify-between gap-2"
                  >
                    <span>
                      <strong className="text-red-300">Triple-Tap SOS Zone</strong> (tap 3× quickly while app is open)
                    </span>
                    <span className="font-mono text-red-300 font-bold">
                      {quickTriggers.tripleTapCount}/3
                    </span>
                  </button>

                  {quickTriggers.shakeCount > 0 && (
                    <div
                      role="status"
                      aria-live="polite"
                      className="w-full py-2.5 px-4 rounded-2xl bg-amber-500/20 border border-amber-400/60 text-xs font-bold text-amber-200 flex items-center justify-between gap-2"
                    >
                      <span>Shake {quickTriggers.shakeCount} of 3</span>
                      <span className="text-[11px] font-normal text-amber-100">
                        Shake {3 - quickTriggers.shakeCount} more time{3 - quickTriggers.shakeCount === 1 ? '' : 's'} within 3s
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* 5D Weather & Telemetry Pill on Home */}
              <div className="glass-card rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 text-slate-200">
                  <CloudSun className="w-4 h-4 text-amber-300 shrink-0" />
                  {sg.weather ? (
                    <span>
                      <strong>{sg.weather.temperatureC}°C</strong> • {sg.weather.condition}{' '}
                      <span className="text-slate-400">
                        (Open-Meteo {formatTimeAgo(sg.weather.fetchedAt)})
                      </span>
                    </span>
                  ) : (
                    <span className="text-slate-400">Weather: Unavailable</span>
                  )}
                </div>
                <div className="flex items-center gap-2 text-slate-300">
                  <Battery className="w-4 h-4 text-emerald-400" />
                  <span>
                    {sg.battery.level !== null ? `${sg.battery.level}% (${sg.battery.source})` : 'Battery Unavailable'}
                  </span>
                </div>
              </div>

              {/* 5D Quick Call Bar on Home */}
              {!activeAlert && (
                <QuickCallBar
                  contacts={myContacts}
                  demoMode={Boolean(sg.snapshot?.config?.demoMode)}
                  onOpenContacts={() => setTab('contacts')}
                />
              )}

              {/* 5B.7 Safety Readiness Card */}
              {!isSilentActive && (
                <WhoCanSeePanel
                  activeAlert={activeAlert}
                  activeJourney={sg.myActiveJourney}
                  contacts={myContacts}
                  onStopSharing={sg.stopSharing}
                />
              )}

              <div className="glass-card rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-400" />
                    Safety Readiness
                  </h3>
                  <span className="text-xs text-slate-400">
                    {[readiness.contactsCount > 0, readiness.hasGps, readiness.hasPin, readiness.hasTestRun].filter(Boolean).length}/4 ready
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <div className="flex items-center gap-2 p-2.5 rounded-xl bg-slate-900/70">
                    <CheckCircle2 className={`w-4 h-4 ${readiness.contactsCount > 0 ? 'text-emerald-400' : 'text-slate-600'}`} />
                    <span>Trusted contacts ({readiness.contactsCount})</span>
                  </div>
                  <div className="flex items-center gap-2 p-2.5 rounded-xl bg-slate-900/70">
                    <CheckCircle2 className={`w-4 h-4 ${readiness.hasGps ? 'text-emerald-400' : 'text-slate-600'}`} />
                    <span>Location ({sg.gpsMode === 'simulated' ? 'Simulated Route' : 'Real GPS'})</span>
                  </div>
                  <div className="flex items-center gap-2 p-2.5 rounded-xl bg-slate-900/70">
                    <CheckCircle2 className={`w-4 h-4 ${readiness.hasPin ? 'text-emerald-400' : 'text-slate-600'}`} />
                    <span>Safety &amp; Duress PIN set</span>
                  </div>
                  <div className="flex items-center gap-2 p-2.5 rounded-xl bg-slate-900/70">
                    <CheckCircle2 className={`w-4 h-4 ${readiness.hasTestRun ? 'text-emerald-400' : 'text-slate-600'}`} />
                    <span>Practice Test SOS run</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {!isResponder && tab === 'map' && (
            <div className="glass-card rounded-2xl p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-semibold flex items-center gap-2.5">
                  <GpsRadarSweep active={sg.gpsStatus === 'active'} />
                  Live Location &amp; Telemetry
                </h2>
                <div className="flex items-center gap-2 text-xs">
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-800 border border-slate-700">
                    <Battery className="w-3.5 h-3.5 text-emerald-400" />
                    {sg.battery.level !== null ? `${sg.battery.level}% (${sg.battery.source})` : 'Unavailable'}
                  </span>
                </div>
              </div>

              <LiveMap
                markers={[
                  {
                    id: account.id,
                    label: `${account.name} (You)`,
                    location: sg.lastValidLocation,
                    color: activeAlert ? '#EF4444' : '#3B82F6',
                  },
                ]}
                trail={activeAlert?.trail || sg.myActiveJourney?.route || []}
                isOffline={sg.isOffline}
              />

              <div className="flex flex-wrap gap-2">
                <ActionButton
                  variant={sg.gpsMode === 'real' ? 'location' : 'subtle'}
                  icon={MapPin}
                  label="Use Real GPS (watchPosition)"
                  onClick={sg.requestRealGps}
                />
                <ActionButton
                  variant={sg.gpsMode === 'simulated' ? 'amber' : 'subtle'}
                  icon={Compass}
                  label="Use Hubballi Simulated Route"
                  onClick={() => {
                    sg.setGpsMode('simulated');
                    sg.setSimulateGpsLoss(false);
                  }}
                />
              </div>

              <WhoCanSeePanel
                activeAlert={activeAlert}
                activeJourney={sg.myActiveJourney}
                contacts={myContacts}
                onStopSharing={sg.stopSharing}
              />
            </div>
          )}

          {!isResponder && tab === 'journey' && (
            <JourneyView
              activeJourney={sg.myActiveJourney}
              contacts={myContacts}
              token={sg.session.token}
              simulateOffline={sg.simulateOffline}
              journeyNearDestination={sg.journeyNearDestination}
              onUpdated={sg.refreshSnapshot}
            />
          )}

          {!isResponder && tab === 'contacts' && (
            <ContactsView
              contacts={myContacts}
              token={sg.session.token}
              simulateOffline={sg.simulateOffline}
              onUpdated={sg.refreshSnapshot}
            />
          )}

          {tab === 'history' && (
            <div className="space-y-4">
              {!isResponder && (
                <IncidentReplay
                  resolvedAlerts={(sg.snapshot?.alerts || []).filter(
                    (a) => a.userId === account?.id && a.status === 'resolved'
                  )}
                />
              )}
              <div className="glass-card rounded-2xl p-4 sm:p-5 space-y-3">
              <h2 className="text-lg font-semibold flex items-center gap-2">
                <History className="w-5 h-5 text-blue-400" /> Activity History
              </h2>
              {!sg.snapshot?.history?.length ? (
                <div className="text-sm text-slate-400 py-6 text-center">
                  No events recorded yet.
                </div>
              ) : (
                <div className="space-y-2">
                  {sg.snapshot.history.map((h) => (
                    <div
                      key={h.id}
                      className="p-3 rounded-xl bg-slate-900/80 border border-slate-800 flex items-start justify-between gap-3 text-xs"
                    >
                      <div>
                        <div className="font-semibold text-slate-200">{h.summary}</div>
                        <div className="text-slate-400 mt-0.5">
                          {new Date(h.timestamp).toLocaleString()}
                          {h.location?.lat ? ` • ${h.location.lat.toFixed(4)}, ${h.location.lng.toFixed(4)}` : ''}
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 uppercase text-[10px] shrink-0">
                        {h.type.replace(/_/g, ' ')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
              </div>
            </div>
          )}

          {!isResponder && tab === 'settings' && (
            <div className="space-y-4">
              <div className="glass-card rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  {theme === 'light' ? (
                    <Sun className="w-5 h-5 text-amber-500 shrink-0" />
                  ) : (
                    <Moon className="w-5 h-5 text-blue-400 shrink-0" />
                  )}
                  <h2 className="text-base font-semibold">{t.themeLabel}</h2>
                </div>
                <div
                  role="group"
                  aria-label={t.themeLabel}
                  className="flex items-center rounded-xl bg-slate-900 border border-slate-700 p-1 gap-1"
                >
                  <button
                    type="button"
                    onClick={() => handleSelectTheme('dark')}
                    aria-pressed={theme === 'dark'}
                    className={`px-3.5 py-2 rounded-lg text-xs font-semibold min-h-[36px] flex items-center gap-1.5 transition ${
                      theme === 'dark' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Moon className="w-3.5 h-3.5" />
                    {t.themeDark}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectTheme('light')}
                    aria-pressed={theme === 'light'}
                    className={`px-3.5 py-2 rounded-lg text-xs font-semibold min-h-[36px] flex items-center gap-1.5 transition ${
                      theme === 'light' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Sun className="w-3.5 h-3.5" />
                    {t.themeLight}
                  </button>
                </div>
              </div>

              <form onSubmit={savePins} className="glass-card rounded-2xl p-4 sm:p-5 space-y-4">
                <h2 className="text-lg font-semibold flex items-center gap-2">
                  <Lock className="w-5 h-5 text-blue-400" /> Safety PIN &amp; Duress PIN
                </h2>
                <p className="text-xs text-slate-400">
                  Your normal PIN (default <code className="text-slate-200">1234</code>) ends an active SOS. Your Duress PIN (default <code className="text-slate-200">9999</code>) appears to stop the alert on your screen while keeping live tracking active and flagging responders.
                </p>
                {settingsMsg && (
                  <div className="p-2.5 rounded-xl bg-blue-500/20 border border-blue-500/40 text-xs text-blue-200">
                    {settingsMsg}
                  </div>
                )}
                <div className="grid grid-cols-2 gap-3">
                  <label className="text-xs text-slate-300 space-y-1">
                    <span>Normal PIN (4 digits)</span>
                    <input
                      type="text"
                      maxLength={4}
                      value={newPin}
                      onChange={(e) => setNewPin(e.target.value)}
                      className="w-full min-h-[48px] px-3 rounded-xl bg-slate-900 border border-slate-700 text-white font-mono"
                    />
                  </label>
                  <label className="text-xs text-slate-300 space-y-1">
                    <span>Duress PIN (4 digits)</span>
                    <input
                      type="text"
                      maxLength={4}
                      value={newDuressPin}
                      onChange={(e) => setNewDuressPin(e.target.value)}
                      className="w-full min-h-[48px] px-3 rounded-xl bg-slate-900 border border-slate-700 text-white font-mono"
                    />
                  </label>
                  <label className="text-xs text-slate-300 space-y-1">
                    <span>Blood Group (Bystander Screen)</span>
                    <input
                      type="text"
                      value={bloodGroup}
                      onChange={(e) => setBloodGroup(e.target.value)}
                      placeholder="e.g. O+"
                      className="w-full min-h-[48px] px-3 rounded-xl bg-slate-900 border border-slate-700 text-white"
                    />
                  </label>
                  <label className="text-xs text-slate-300 space-y-1">
                    <span>Medical Notes (Optional)</span>
                    <input
                      type="text"
                      value={medicalNotes}
                      onChange={(e) => setMedicalNotes(e.target.value)}
                      placeholder="Allergies, conditions..."
                      className="w-full min-h-[48px] px-3 rounded-xl bg-slate-900 border border-slate-700 text-white"
                    />
                  </label>
                </div>
                <button
                  type="submit"
                  className="px-5 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold"
                >
                  Save PINs &amp; Medical Info
                </button>
              </form>

              {/* Possible Accident Detection (Experimental, Opt-In) */}
              <div className="glass-card rounded-2xl p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold">Possible Accident Detection (Experimental)</h2>
                    <p className="text-xs text-slate-400">
                      Detects ~{accidentDetection.impactG}g impact followed by ~10s stillness, then starts a 15s &ldquo;Are you OK?&rdquo; alarm.
                    </p>
                  </div>
                  <SpringToggle
                    checked={accidentDetection.accidentEnabled}
                    onChange={(v) => accidentDetection.toggleAccidentDetection(v)}
                    label="Toggle Possible Accident Detection"
                  />
                </div>

                {accidentDetection.accidentEnabled && (
                  <label className="flex items-center justify-between gap-3 text-xs text-slate-300">
                    <span>Impact Threshold ({accidentDetection.impactG}g):</span>
                    <input
                      type="range"
                      min={2}
                      max={5}
                      step={0.5}
                      value={accidentDetection.impactG}
                      onChange={(e) => accidentDetection.setImpactG(Number(e.target.value))}
                      className="w-40 accent-blue-500"
                    />
                  </label>
                )}

                <p className="text-xs text-amber-200/90 bg-amber-500/10 border border-amber-500/30 rounded-xl p-3">
                  Disclosure: Detection works only while the app is open with the screen on, and can miss accidents or give false alarms.
                </p>
              </div>

              {/* 5D Quick Triggers & Honest Power-Button Disclosure */}
              <div className="glass-card rounded-2xl p-4 sm:p-5 space-y-4">
                <h2 className="text-lg font-semibold flex items-center gap-2">
                  <ShieldAlert className="w-5 h-5 text-red-400" /> Quick Triggers &amp; Device Limits
                </h2>

                <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-900/80 border border-slate-800">
                  <div>
                    <div className="text-sm font-semibold text-slate-200">Shake to Trigger SOS (Opt-in)</div>
                    <div className="text-xs text-slate-400">
                      Requires 3 separate moderate shakes within 3 seconds. Works only while the app is open with the screen on.
                      {quickTriggers.motionPermission === 'denied' && ' (Motion permission denied)'}
                      {quickTriggers.motionPermission === 'unsupported' && ' (Motion sensor unavailable)'}
                    </div>
                  </div>
                  <SpringToggle
                    checked={quickTriggers.shakeEnabled}
                    onChange={(v) => quickTriggers.toggleShake(v)}
                    label="Toggle Shake to Trigger SOS"
                  />
                </div>

                {quickTriggers.shakeEnabled && (
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-slate-300">Shake Sensitivity:</span>
                    <div className="flex gap-1.5">
                      {['low', 'medium', 'high'].map((lvl) => (
                        <button
                          key={lvl}
                          type="button"
                          onClick={() => quickTriggers.setShakeSensitivity(lvl)}
                          className={`px-3 py-1.5 rounded-lg capitalize font-semibold border min-h-[36px] ${
                            quickTriggers.shakeSensitivity === lvl
                              ? 'bg-blue-600 border-blue-400 text-white'
                              : 'bg-slate-900 border-slate-700 text-slate-300'
                          }`}
                        >
                          {lvl}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="p-3 rounded-xl bg-slate-900/70 border border-slate-700/70 text-xs text-slate-300 space-y-1">
                  <div className="font-semibold text-slate-200">Power-Button SOS Limitation</div>
                  <p className="text-slate-400">
                    Web browsers cannot detect hardware power-button presses. SAFE YOU does not fake power-button detection. A native app is required for hardware button triggers; you can separately enable your phone&apos;s built-in Emergency SOS in device settings.
                  </p>
                </div>
              </div>

              <DemoControlPanel
                token={sg.session.token}
                config={sg.snapshot?.config}
                activeJourney={sg.myActiveJourney}
                simulateOffline={sg.simulateOffline}
                setSimulateOffline={sg.setSimulateOffline}
                simulateGpsLoss={sg.simulateGpsLoss}
                setSimulateGpsLoss={sg.setSimulateGpsLoss}
                gpsMode={sg.gpsMode}
                setGpsMode={sg.setGpsMode}
                onSimulateAccident={accidentDetection.simulateAccident}
                onUpdated={sg.refreshSnapshot}
              />

              <SensorDemoPanel
                accidentDetection={accidentDetection}
                weather={sg.weather}
              />

              <div className="glass-card rounded-2xl p-4 flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold">Install SAFE YOU App (PWA)</div>
                  <div className="text-xs text-slate-400">Add to Home Screen for standalone view &amp; Send SOS shortcut.</div>
                </div>
                <button
                  type="button"
                  onClick={handleInstallApp}
                  className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center gap-1.5 shrink-0"
                >
                  <Download className="w-4 h-4" /> Install App
                </button>
              </div>
            </div>
          )}

          {/* --- RESPONDER TABS --- */}
          {isResponder && tab === 'responder' && (
            <ResponderView
              account={account}
              alerts={sg.snapshot?.alerts || []}
              incidents={sg.snapshot?.incidents || []}
              journeys={sg.snapshot?.journeys || []}
              isOffline={sg.isOffline}
              onAction={sg.responderAction}
            />
          )}

          {isResponder && tab === 'demo' && (
            <DemoControlPanel
              token={sg.session.token}
              config={sg.snapshot?.config}
              activeJourney={null}
              simulateOffline={sg.simulateOffline}
              setSimulateOffline={sg.setSimulateOffline}
              simulateGpsLoss={sg.simulateGpsLoss}
              setSimulateGpsLoss={sg.setSimulateGpsLoss}
              gpsMode={sg.gpsMode}
              setGpsMode={sg.setGpsMode}
              onUpdated={sg.refreshSnapshot}
            />
          )}
          </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-slate-950/95 backdrop-blur-lg border-t border-slate-800 flex items-center justify-around px-1 py-1"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`relative flex flex-col items-center justify-center px-2 py-1.5 rounded-xl text-[11px] font-medium min-w-[52px] ${
                active ? 'text-blue-400' : 'text-slate-400'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="bottom-nav-indicator"
                  className="absolute inset-0 rounded-xl bg-blue-500/15 border border-blue-500/30"
                  transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                />
              )}
              <Icon className="relative w-5 h-5 mb-0.5" />
              <span className="relative">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Modals */}
      <ResolvePinModal
        isOpen={pinModalOpen}
        onClose={() => setPinModalOpen(false)}
        hasPin={Boolean(account?.hasPin && !activeAlert?.isTest)}
        onSubmit={(pin) => sg.resolveAlert(activeAlert.id, pin)}
      />

      <FakeCallOverlay
        active={fakeCallActive}
        callerName="Mom"
        onClose={() => setFakeCallActive(false)}
      />

      <OnboardingModal
        isOpen={onboardingOpen}
        onComplete={completeOnboarding}
        onRequestGps={sg.requestRealGps}
      />

      <AreYouOkOverlay
        accidentState={accidentState}
        onImOk={handleAccidentImOk}
      />

      <BystanderOfflineScreen
        active={bystanderActive}
        account={account}
        contacts={myContacts}
        lastValidLocation={sg.lastValidLocation}
        onDismiss={() => setBystanderActive(false)}
      />
    </div>
  );
}
