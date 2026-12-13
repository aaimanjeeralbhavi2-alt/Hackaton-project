import { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';

export default function SirenToggle({ active = false, isSilent = false }) {
  const [sirenOn, setSirenOn] = useState(false);
  const ctxRef = useRef(null);
  const timerRef = useRef(null);

  useEffect(() => {
    if (!active || isSilent) {
      setSirenOn(false);
    }
  }, [active, isSilent]);

  useEffect(() => {
    if (!sirenOn || !active || isSilent) return;

    let audioCtx = null;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (AudioContext) {
        audioCtx = new AudioContext();
        ctxRef.current = audioCtx;
      }
    } catch {}

    const pulse = () => {
      if (!audioCtx) return;
      try {
        if (audioCtx.state === 'suspended') audioCtx.resume();
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(660, audioCtx.currentTime);
        osc.frequency.linearRampToValueAtTime(980, audioCtx.currentTime + 0.35);
        osc.frequency.linearRampToValueAtTime(660, audioCtx.currentTime + 0.7);
        gain.gain.setValueAtTime(0.4, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.02, audioCtx.currentTime + 0.75);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start();
        osc.stop(audioCtx.currentTime + 0.75);
      } catch {}
    };

    pulse();
    timerRef.current = setInterval(pulse, 800);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      try {
        if (ctxRef.current) ctxRef.current.close();
      } catch {}
    };
  }, [sirenOn, active, isSilent]);

  if (!active || isSilent) return null;

  return (
    <button
      type="button"
      onClick={() => setSirenOn((v) => !v)}
      aria-pressed={sirenOn}
      className={`w-full py-3 px-4 rounded-xl text-xs font-bold border flex items-center justify-center gap-2 transition ${
        sirenOn
          ? 'bg-red-600 border-red-300 text-white shadow-[0_0_24px_rgba(239,68,68,0.5)] animate-pulse'
          : 'bg-slate-900/80 hover:bg-slate-800 border-slate-700 text-slate-200'
      }`}
    >
      {sirenOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 text-slate-400" />}
      {sirenOn ? 'Loud Siren ON (Tap to Mute)' : 'Loud Siren OFF (Tap to Sound Alarm)'}
    </button>
  );
}
