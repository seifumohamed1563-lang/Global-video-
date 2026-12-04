import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';

interface SplashScreenProps {
  durationMs?: number;
}

export function SplashScreen({ durationMs = 1800 }: SplashScreenProps) {
  const [visible, setVisible] = useState(true);
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setVisible(false);
    }, durationMs);
    return () => window.clearTimeout(timer);
  }, [durationMs]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="global-video-splash"
          initial={{ opacity: 1 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, scale: prefersReducedMotion ? 1 : 1.03 }}
          transition={{ duration: prefersReducedMotion ? 0.15 : 0.38, ease: 'easeOut' }}
          aria-label="Loading Global Video"
          role="status"
          className="fixed inset-0 z-[100] bg-black flex flex-col items-center justify-center select-none overflow-hidden"
        >
          {/* Ambient dual neon radial glow */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 flex items-center justify-center"
          >
            <motion.div
              animate={
                prefersReducedMotion
                  ? undefined
                  : {
                      scale: [0.95, 1.08, 0.95],
                      opacity: [0.28, 0.45, 0.28],
                    }
              }
              transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
              className="w-72 h-72 rounded-full bg-gradient-to-tr from-[#00F2EA]/35 via-[#A855F7]/20 to-[#FF0050]/35 blur-3xl"
            />
          </div>

          <div className="relative z-10 flex flex-col items-center">
            {/* Pulsing Globe-Play Emblem */}
            <motion.div
              initial={{ scale: prefersReducedMotion ? 1 : 0.86, opacity: 0 }}
              animate={
                prefersReducedMotion
                  ? { scale: 1, opacity: 1 }
                  : {
                      scale: [0.94, 1.05, 0.98, 1.02],
                      opacity: 1,
                    }
              }
              transition={{
                duration: prefersReducedMotion ? 0.2 : 1.8,
                ease: 'easeInOut',
              }}
              className="relative flex items-center justify-center"
            >
              <div
                aria-hidden="true"
                className="absolute inset-0 rounded-[28px] bg-gradient-to-br from-[#00F2EA]/40 to-[#FF0050]/40 blur-xl"
              />
              <img
                src="/icon.svg"
                alt="Global Video logo"
                className="relative w-24 h-24 rounded-[26px] border border-white/10 shadow-[0_0_40px_rgba(0,242,234,0.22),0_0_40px_rgba(255,0,80,0.22)]"
              />
            </motion.div>

            {/* Brand wordmark */}
            <motion.div
              initial={{ opacity: 0, y: prefersReducedMotion ? 0 : 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.12, ease: 'easeOut' }}
              className="mt-5 text-center"
            >
              <h1 className="text-2xl font-display font-extrabold tracking-tight text-white">
                Global Video
              </h1>
              <p className="mt-1 text-xs font-medium tracking-wide text-white/50">
                Short-form worlds in motion
              </p>
            </motion.div>

            {/* Sleek neon progress track */}
            <div className="mt-7 w-40 h-[3px] rounded-full bg-white/10 overflow-hidden">
              <motion.div
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{
                  duration: durationMs / 1000,
                  ease: [0.22, 1, 0.36, 1],
                }}
                style={{ transformOrigin: 'left center' }}
                className="w-full h-full rounded-full bg-gradient-to-r from-[#00F2EA] via-[#A855F7] to-[#FF0050] shadow-[0_0_12px_rgba(0,242,234,0.6)]"
              />
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
