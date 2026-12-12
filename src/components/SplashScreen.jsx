import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Shield, MapPin } from 'lucide-react';

const TITLE = 'SAFEguard';

export default function SplashScreen({ onDone }) {
  const [phase, setPhase] = useState(0);

  useEffect(() => {
    const t1 = setTimeout(() => setPhase(1), 900);
    const t2 = setTimeout(() => setPhase(2), 1800);
    const t3 = setTimeout(() => setPhase(3), 3600);
    const tDone = setTimeout(onDone, 4400);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      clearTimeout(tDone);
    };
  }, [onDone]);

  const particles = Array.from({ length: 12 }, (_, i) => {
    const angle = (i / 12) * Math.PI * 2;
    return {
      id: i,
      x: Math.cos(angle) * 110,
      y: Math.sin(angle) * 110,
    };
  });

  return (
    <motion.div
      initial={{ opacity: 1, scale: 1 }}
      animate={phase === 3 ? { opacity: 0, scale: 1.15 } : { opacity: 1, scale: 1 }}
      transition={{ duration: 0.7, ease: 'easeInOut' }}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#070B19] text-white overflow-hidden px-6"
      role="dialog"
      aria-label="SAFEguard welcome animation"
    >
      {/* Blue light sweep */}
      <motion.div
        initial={{ x: '-120%', opacity: 0 }}
        animate={phase >= 2 ? { x: '120%', opacity: [0, 0.35, 0] } : {}}
        transition={{ duration: 1.2, ease: 'easeInOut' }}
        className="pointer-events-none absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-blue-500/30 to-transparent skew-x-12"
      />

      <div className="relative flex items-center justify-center w-32 h-32 mb-6">
        {/* Converging particles */}
        {particles.map((p) => (
          <motion.span
            key={p.id}
            initial={{ x: p.x, y: p.y, opacity: 0, scale: 0.4 }}
            animate={{ x: 0, y: 0, opacity: phase >= 1 ? 0 : 0.9, scale: 1 }}
            transition={{ duration: 0.9, ease: 'easeOut' }}
            className="absolute w-2.5 h-2.5 rounded-full bg-blue-400 shadow-[0_0_10px_#3B82F6]"
          />
        ))}

        {/* Shield */}
        <motion.div
          initial={{ scale: 0.5, opacity: 0 }}
          animate={{ scale: phase >= 1 ? 1 : 0.6, opacity: phase >= 1 ? 1 : 0 }}
          transition={{ duration: 0.6, type: 'spring' }}
          className="relative flex items-center justify-center w-24 h-24 rounded-3xl bg-blue-500/15 border border-blue-400/40 shadow-[0_0_40px_rgba(59,130,246,0.3)]"
        >
          <Shield className="w-14 h-14 text-blue-400" strokeWidth={1.8} />
          <motion.div
            initial={{ scale: 0, y: -8, opacity: 0 }}
            animate={phase >= 1 ? { scale: 1, y: 0, opacity: 1 } : {}}
            transition={{ delay: 0.25, type: 'spring' }}
            className="absolute"
          >
            <MapPin className="w-6 h-6 text-red-400 fill-red-500/30" />
          </motion.div>
        </motion.div>
      </div>

      {/* Letter-by-letter reveal */}
      <div className="flex items-center tracking-tight text-3xl font-bold mb-2" aria-label="SAFEguard">
        {TITLE.split('').map((ch, idx) => (
          <motion.span
            key={idx}
            initial={{ opacity: 0, y: 10 }}
            animate={phase >= 1 ? { opacity: 1, y: 0 } : {}}
            transition={{ delay: 0.3 + idx * 0.06, duration: 0.25 }}
            className={idx < 4 ? 'text-white' : 'text-blue-400'}
          >
            {ch}
          </motion.span>
        ))}
      </div>

      <motion.p
        initial={{ opacity: 0 }}
        animate={{ opacity: phase >= 2 ? 0.8 : 0 }}
        className="text-sm text-slate-400 text-center max-w-xs"
      >
        One-hand emergency coordination &amp; trusted responder network
      </motion.p>

      <button
        type="button"
        onClick={onDone}
        className="mt-10 px-6 py-3 rounded-full text-sm font-medium text-slate-300 hover:text-white bg-slate-800/70 border border-slate-700/80 transition"
      >
        Skip intro
      </button>
    </motion.div>
  );
}
