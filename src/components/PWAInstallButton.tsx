import { useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
  className?: string;
}

export function PWAInstallButton({
  compact = false,
  className = '',
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (!accepted) return;
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={`flex items-center justify-center gap-2 rounded-xl bg-[#11131A] hover:bg-[#1B1E28] border border-white/15 text-white font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00F2EA] ${
          compact ? 'h-9 px-3 text-xs' : 'h-10 px-4 text-xs'
        } ${className}`}
      >
        {isIOS ? (
          <Share className="w-3.5 h-3.5 text-[#00F2EA]" />
        ) : (
          <Download className="w-3.5 h-3.5 text-[#00F2EA]" />
        )}
        <span>{isIOS ? 'Install on iOS' : 'Install App'}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          onClick={() => setShowGuide(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Install Global Video app"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl bg-[#0D0F14] border border-white/15 p-6 text-white shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <img
                  src="/icon.svg"
                  alt=""
                  aria-hidden="true"
                  className="w-7 h-7 rounded-lg"
                />
                <h3 className="text-base font-display font-bold tracking-tight">
                  Install Global Video
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install instructions"
                className="min-h-[40px] min-w-[40px] -mr-2 flex items-center justify-center text-white/60 hover:text-white rounded-full"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="space-y-2.5 text-sm text-white/80 leading-relaxed list-decimal list-inside">
                <li>
                  Open this page in <strong className="text-white">Safari</strong>{' '}
                  (not an embedded preview frame).
                </li>
                <li>
                  Tap the <strong className="text-white">Share</strong> button in
                  Safari&apos;s toolbar.
                </li>
                <li>
                  Scroll down and tap{' '}
                  <strong className="text-white">Add to Home Screen</strong>, then
                  tap <strong className="text-white">Add</strong>.
                </li>
              </ol>
            ) : (
              <div className="space-y-2.5 text-sm text-white/80 leading-relaxed">
                <div className="flex items-start gap-2.5 p-3 rounded-xl bg-black border border-white/10">
                  <Smartphone className="w-4 h-4 text-[#00F2EA] shrink-0 mt-0.5" />
                  <p className="text-xs text-white/75 leading-relaxed">
                    If you are viewing inside a preview frame, open the live URL
                    directly in Chrome, Edge, or Safari first so your device can
                    install the standalone app.
                  </p>
                </div>
                <ol className="space-y-2 text-sm text-white/80 list-decimal list-inside">
                  <li>
                    Open the browser menu (<strong className="text-white">⋮</strong>{' '}
                    in Android Chrome or install icon in the address bar).
                  </li>
                  <li>
                    Tap <strong className="text-white">Install app</strong> or{' '}
                    <strong className="text-white">Add to Home screen</strong>.
                  </li>
                </ol>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full h-11 rounded-xl bg-gradient-to-r from-[#00F2EA] to-[#FF0050] text-black font-bold text-sm transition-opacity hover:opacity-95"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}
