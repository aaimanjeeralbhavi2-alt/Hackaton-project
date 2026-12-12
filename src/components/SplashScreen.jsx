import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Shield, MapPin } from 'lucide-react';

const TITLE = 'SAFE YOU';

export default function SplashScreen({ onDone }) {
  // Phase 0 (0-1s): glowing particles gather into a shield
  // Phase 1 (1-2s): location pin drops in & "SAFE YOU" reveals letter by letter
  // Phase 2 (2-3s): blue light sweeps logo, then zooms into Home
  const [phase, setPhase] = useState(0);

  useEffect(() => {
    const t1 = setTimeout(() => setPhase(1), 1000);
    const t2 = setTimeout(() => setPhase(2), 2000);
    const tZoom = setTimeout(() => setPhase(3), 2550);
    const tDone = setTimeout(onDone, 3000);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(tZoom);
      clearTimeout(tDone);
    };
  }, [onDone]);

  const particles = Array.from({ length: 14 }, (_, i) => {
    const angle = (i / 14) * Math.PI * 2;
    return {
      id: i,
      x: Math.cos(angle) * 115,
      y: Math.sin(angle) * 115,
    };
  });

  return (
    <motion.div
      initial={{ opacity: 1, scale: 1 }}
      animate={phase === 3 ? { opacity: 0, scale: 1.22 } : { opacity: 1, scale: 1 }}
      transition={{ duration: 0.45, ease: 'easeInOut' }}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#070B19] text-white overflow-hidden px-6"
      role="dialog"
      aria-label="SAFE YOU welcome animation"
    >
      {/* 2-3s: Blue light sweep across logo */}
      <motion.div
        initial={{ x: '-120%', opacity: 0 }}
        animate={phase >= 2 ? { x: '120%', opacity: [0, 0.45, 0] } : {}}
        transition={{ duration: 0.55, ease: 'easeInOut' }}
        className="pointer-events-none absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-blue-400/35 to-transparent skew-x-12"
      />

      <div className="relative flex items-center justify-center w-32 h-32 mb-6">
        {/* 0-1s: Glowing particles gather into shield */}
        {particles.map((p) => (
          <motion.span
            key={p.id}
            initial={{ x: p.x, y: p.y, opacity: 0.95, scale: 0.6 }}
            animate={{ x: 0, y: 0, opacity: phase >= 1 ? 0 : 0.95, scale: phase >= 1 ? 0.2 : 1 }}
            transition={{ duration: 0.9, ease: 'easeOut' }}
            className="absolute w-2.5 h-2.5 rounded-full bg-blue-400 shadow-[0_0_12px_#3B82F6]"
          />
        ))}

        {/* Shield forms at ~0.5-1s */}
        <motion.div
          initial={{ scale: 0.4, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ delay: 0.35, duration: 0.55, type: 'spring', stiffness: 220, damping: 18 }}
          className="relative flex items-center justify-center w-24 h-24 rounded-3xl bg-gradient-to-br from-blue-500/25 to-cyan-500/15 border border-blue-400/50 shadow-[0_0_45px_rgba(59,130,246,0.38)]"
        >
          <Shield className="w-14 h-14 text-blue-400" strokeWidth={1.8} />

          {/* 1-2s: Location pin drops in */}
          <motion.div
            initial={{ scale: 0, y: -28, opacity: 0 }}
            animate={phase >= 1 ? { scale: 1, y: 0, opacity: 1 } : {}}
            transition={{ duration: 0.45, type: 'spring', stiffness: 280, damping: 18 }}
            className="absolute"
          >
            <MapPin className="w-6 h-6 text-rose-400 fill-rose-500/35 drop-shadow-[0_0_8px_rgba(244,63,94,0.6)]" />
          </motion.div>
        </motion.div>
      </div>

      {/* 1-2s: "SAFE YOU" appears letter by letter */}
      <div className="flex items-center tracking-tight text-3xl font-bold font-display mb-2" aria-label="SAFE YOU">
        {TITLE.split('').map((ch, idx) => (
          <motion.span
            key={idx}
            initial={{ opacity: 0, y: 12 }}
            animate={phase >= 1 ? { opacity: 1, y: 0 } : {}}
            transition={{ delay: idx * 0.055, duration: 0.2 }}
            className={idx < 4 ? 'text-white' : idx === 4 ? 'w-2' : 'text-blue-400'}
          >
            {ch === ' ' ? '\u00A0' : ch}
          </motion.span>
        ))}
      </div>

      <motion.p
        initial={{ opacity: 0 }}
        animate={{ opacity: phase >= 1 ? 0.85 : 0 }}
        transition={{ delay: 0.35, duration: 0.35 }}
        className="text-sm text-slate-300 text-center max-w-xs"
      >
        One-hand emergency coordination &amp; trusted responder network
      </motion.p>
    </motion.div>
  );
}
