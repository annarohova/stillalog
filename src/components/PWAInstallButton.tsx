import React, { useEffect, useState } from 'react';
import { Download, Share, Smartphone, WifiOff, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const install = async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    isIOS,
    install,
  };
}

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
}

interface PWAInstallButtonProps {
  variant?: 'compact' | 'card';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'compact' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    if (variant === 'card') {
      return (
        <p className="text-sm text-[#A8BCC9]">
          StillaLog is running in installed standalone app mode on this device.
        </p>
      );
    }
    return null;
  }

  const handleTrigger = async () => {
    if (isInstallable) {
      await install();
    } else {
      setShowGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleTrigger}
        className={
          variant === 'card'
            ? 'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#3B546E] bg-[#24364A] px-4 py-2.5 text-sm font-medium text-[#EBF1F5] hover:bg-[#2D435B] whitespace-nowrap shrink-0'
            : 'inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#334B63] bg-[#1C2A3B] px-3.5 py-2 text-xs font-medium text-[#EBF1F5] hover:bg-[#24364A] whitespace-nowrap shrink-0'
        }
      >
        {isIOS ? (
          <Smartphone className="h-4 w-4 text-[#F5C954]" aria-hidden="true" />
        ) : (
          <Download className="h-4 w-4 text-[#F5C954]" aria-hidden="true" />
        )}
        {isInstallable ? 'Install App' : isIOS ? 'Install on iPhone' : 'Install PWA'}
      </button>

      {showGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-guide-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#091018]/75 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#334B63] bg-[#1C2A3B] p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <h3 id="pwa-guide-title" className="text-lg font-semibold text-[#EBF1F5]">
                Install StillaLog on iPhone &amp; Linux
              </h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install instructions"
                className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-[#A8BCC9] hover:bg-[#24364A] hover:text-[#EBF1F5]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-4 text-sm text-[#B8C9D5]">
              <div>
                <p className="font-semibold text-[#EBF1F5]">iPhone / iPad (Safari)</p>
                <ol className="mt-1.5 list-decimal space-y-1 pl-5 leading-relaxed">
                  <li>
                    Tap the <span className="inline-flex items-center gap-1 font-medium text-[#F5C954]"><Share className="h-3.5 w-3.5" /> Share</span> button in Safari.
                  </li>
                  <li>
                    Scroll down and tap <strong className="font-semibold text-[#EBF1F5]">Add to Home Screen</strong>.
                  </li>
                  <li>
                    Pinning to the Home Screen protects local storage from Safari eviction and enables full offline access.
                  </li>
                </ol>
              </div>

              <div className="border-t border-[#2E435A] pt-3">
                <p className="font-semibold text-[#EBF1F5]">Linux / Kubuntu (Chrome, Edge, Brave)</p>
                <p className="mt-1 leading-relaxed">
                  Click the install icon in the browser address bar (or menu → <strong className="text-[#EBF1F5]">Save and Share → Install StillaLog</strong>) to launch it as a standalone desktop window.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 min-h-[44px] w-full rounded-xl bg-[#F5C954] px-4 py-2.5 text-sm font-semibold text-[#141F2D] hover:bg-[#E5B33C]"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="no-print fixed bottom-20 left-4 z-40 flex items-center gap-2 rounded-xl border border-[#C99B3E]/70 bg-[#252017] px-3.5 py-2 text-xs font-medium text-[#F5ECD9] shadow-lg md:bottom-4"
    >
      <WifiOff className="h-3.5 w-3.5 text-[#F5C954]" aria-hidden="true" />
      <span>Offline mode — local parser &amp; local storage active</span>
    </div>
  );
};
