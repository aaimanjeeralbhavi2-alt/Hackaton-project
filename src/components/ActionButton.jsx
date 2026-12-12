import { useState } from 'react';
import { motion } from 'motion/react';
import { Loader2 } from 'lucide-react';

const VARIANTS = {
  sos: 'bg-gradient-to-r from-red-500 via-rose-500 to-pink-600 text-white shadow-[0_0_24px_rgba(244,63,94,0.4)] border border-rose-300/40',
  journey: 'bg-gradient-to-r from-blue-600 to-cyan-500 text-white shadow-[0_0_20px_rgba(6,182,212,0.35)] border border-cyan-300/35',
  call: 'bg-gradient-to-r from-emerald-600 to-teal-500 text-white shadow-[0_0_20px_rgba(20,184,166,0.35)] border border-teal-300/35',
  location: 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-[0_0_20px_rgba(139,92,246,0.35)] border border-violet-300/35',
  amber: 'bg-gradient-to-r from-amber-500 to-orange-600 text-white shadow-[0_0_20px_rgba(245,158,11,0.35)] border border-amber-300/35',
  cancel: 'bg-white hover:bg-slate-100 text-slate-950 shadow-lg border-2 border-white font-bold',
  subtle: 'bg-slate-900/85 hover:bg-slate-800 text-slate-100 border border-slate-700',
};

export function ActionButton({
  variant = 'journey',
  icon: Icon,
  label,
  loading = false,
  disabled = false,
  onClick,
  type = 'button',
  className = '',
  ariaLabel,
}) {
  const [ripple, setRipple] = useState(null);

  const handleClick = (e) => {
    if (disabled || loading) return;
    const rect = e.currentTarget.getBoundingClientRect();
    setRipple({
      x: e.clientX ? e.clientX - rect.left : rect.width / 2,
      y: e.clientY ? e.clientY - rect.top : rect.height / 2,
      key: Date.now(),
    });
    setTimeout(() => setRipple(null), 500);
    if (onClick) onClick(e);
  };

  return (
    <motion.button
      type={type}
      disabled={disabled || loading}
      aria-label={ariaLabel || label}
      whileTap={disabled || loading ? undefined : { scale: 0.96 }}
      onClick={handleClick}
      className={`relative overflow-hidden min-h-[48px] px-4 py-3 rounded-2xl font-semibold text-sm flex items-center justify-center gap-2 transition select-none disabled:opacity-45 disabled:cursor-not-allowed ${
        VARIANTS[variant] || VARIANTS.journey
      } ${className}`}
    >
      {ripple && (
        <motion.span
          key={ripple.key}
          initial={{ scale: 0, opacity: 0.45 }}
          animate={{ scale: 4, opacity: 0 }}
          transition={{ duration: 0.45, ease: 'easeOut' }}
          style={{ left: ripple.x, top: ripple.y }}
          className="pointer-events-none absolute w-10 h-10 -ml-5 -mt-5 rounded-full bg-white/40"
        />
      )}
      {loading ? (
        <Loader2 className="w-4 h-4 animate-spin shrink-0" />
      ) : (
        Icon && <Icon className="w-4 h-4 shrink-0" />
      )}
      <span>{loading ? 'Working...' : label}</span>
    </motion.button>
  );
}

export function SpringToggle({ checked, onChange, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex items-center w-14 h-8 rounded-full p-1 transition-colors shrink-0 min-h-[32px] ${
        checked ? 'bg-gradient-to-r from-emerald-500 to-teal-500' : 'bg-slate-700'
      }`}
    >
      <motion.span
        layout
        transition={{ type: 'spring', stiffness: 520, damping: 32 }}
        className={`w-6 h-6 rounded-full bg-white shadow-md ${checked ? 'ml-6' : 'ml-0'}`}
      />
    </button>
  );
}
