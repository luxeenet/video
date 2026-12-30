'use client';

import { useEffect, useState } from 'react';
import { Bell, BellRing, Download, X, Smartphone } from 'lucide-react';
import { apiFetch } from '@/lib/api';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export async function subscribeToPush(platformId?: string | null): Promise<boolean> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator) || !('PushManager' in window)) {
    return false;
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return false;

  const reg = await navigator.serviceWorker.register('/sw.js');
  await navigator.serviceWorker.ready;

  const { data } = await apiFetch<{ data: { publicKey: string } }>('/api/v1/push/vapid-public-key');
  const applicationServerKey = urlBase64ToUint8Array(data.publicKey);

  let subscription = await reg.pushManager.getSubscription();
  if (!subscription) {
    subscription = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: applicationServerKey.buffer as ArrayBuffer,
    });
  }

  const json = subscription.toJSON();
  if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
    return false;
  }

  await apiFetch('/api/v1/push/subscribe', {
    method: 'POST',
    body: JSON.stringify({
      endpoint: json.endpoint,
      keys: {
        p256dh: json.keys.p256dh,
        auth: json.keys.auth,
      },
      ...(platformId ? { platformId } : {}),
    }),
  });

  return true;
}

export function PwaHeaderActions({ platformId }: { platformId?: string | null }) {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [subscribed, setSubscribed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pushSupported, setPushSupported] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    if ('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window) {
      setPushSupported(true);
      navigator.serviceWorker.register('/sw.js').then(async (reg) => {
        const sub = await reg.pushManager.getSubscription();
        if (sub && Notification.permission === 'granted') {
          setSubscribed(true);
        }
      }).catch(() => {});
    }

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    return () => window.removeEventListener('beforeinstallprompt', onBeforeInstall);
  }, []);

  const handleInstall = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const res = await deferredPrompt.userChoice;
    if (res.outcome === 'accepted') {
      setDeferredPrompt(null);
    }
  };

  const handleEnablePush = async () => {
    if (subscribed || busy) return;
    setBusy(true);
    try {
      const ok = await subscribeToPush(platformId);
      if (ok) setSubscribed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex items-center gap-1.5">
      {deferredPrompt && (
        <button
          type="button"
          onClick={handleInstall}
          title="Weka App"
          className="inline-flex items-center gap-1.5 rounded-full border border-blue-500/40 bg-blue-600/20 px-2.5 py-1.5 text-xs font-medium text-blue-300 hover:bg-blue-600/30 transition-colors"
        >
          <Download className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Weka App</span>
        </button>
      )}
      {pushSupported && !subscribed && (
        <button
          type="button"
          onClick={handleEnablePush}
          disabled={busy}
          title="Washa Arifa za Video Mpya"
          className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-[#181c24] px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-[#222733] transition-colors disabled:opacity-60"
        >
          <Bell className="h-3.5 w-3.5 text-amber-400" />
          <span className="hidden md:inline">Arifa</span>
        </button>
      )}
      {subscribed && (
        <span
          title="Arifa za video mpya zimewashwa"
          className="inline-flex items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-1.5 text-[11px] font-medium text-emerald-300"
        >
          <BellRing className="h-3.5 w-3.5" />
        </span>
      )}
    </div>
  );
}

export function PwaManager() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showBanner, setShowBanner] = useState(false);
  const [pushSupported, setPushSupported] = useState(false);
  const [subscribed, setSubscribed] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const dismissedAt = Number(localStorage.getItem('pwa_banner_dismissed_at') || '0');
    const recentlyDismissed = Date.now() - dismissedAt < 3 * 24 * 60 * 60 * 1000;

    let isStandalone = window.matchMedia('(display-mode: standalone)').matches;
    if ('standalone' in window.navigator && (window.navigator as { standalone?: boolean }).standalone) {
      isStandalone = true;
    }

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').then(async (reg) => {
        if ('PushManager' in window && 'Notification' in window) {
          setPushSupported(true);
          const sub = await reg.pushManager.getSubscription();
          const hasSub = Boolean(sub && Notification.permission === 'granted');
          setSubscribed(hasSub);
          if (!hasSub && !recentlyDismissed && Notification.permission !== 'denied') {
            setShowBanner(true);
          }
        }
      }).catch(() => {});
    }

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      if (!isStandalone && !recentlyDismissed) {
        setShowBanner(true);
      }
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    return () => window.removeEventListener('beforeinstallprompt', onBeforeInstall);
  }, []);

  const dismiss = () => {
    setShowBanner(false);
    localStorage.setItem('pwa_banner_dismissed_at', String(Date.now()));
  };

  const handleInstall = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const res = await deferredPrompt.userChoice;
    if (res.outcome === 'accepted') {
      setDeferredPrompt(null);
      if (subscribed || !pushSupported) setShowBanner(false);
    }
  };

  const handleSubscribe = async () => {
    setBusy(true);
    try {
      const ok = await subscribeToPush(null);
      if (ok) {
        setSubscribed(true);
        if (!deferredPrompt) setShowBanner(false);
      }
    } finally {
      setBusy(false);
    }
  };

  if (!showBanner || (!deferredPrompt && (!pushSupported || subscribed))) {
    return null;
  }

  return (
    <div className="fixed bottom-4 right-4 left-4 sm:left-auto sm:w-96 z-50 rounded-2xl border border-white/15 bg-[#121620]/95 p-4 text-white shadow-2xl backdrop-blur-md">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-600/20 text-blue-400">
            <Smartphone className="h-5 w-5" />
          </span>
          <div>
            <p className="text-xs font-bold text-white">Pata App & Arifa za Video Mpya</p>
            <p className="text-[11px] text-zinc-400">
              Weka app kwenye simu yako na upate taarifa papo hapo video mpya ikipakiwa.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={dismiss}
          aria-label="Funga"
          className="rounded-full p-1 text-zinc-400 hover:bg-white/10 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        {deferredPrompt && (
          <button
            type="button"
            onClick={handleInstall}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-500 transition-colors"
          >
            <Download className="h-3.5 w-3.5" />
            Weka App
          </button>
        )}
        {pushSupported && !subscribed && (
          <button
            type="button"
            onClick={handleSubscribe}
            disabled={busy}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full border border-white/15 bg-[#181c24] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#222733] transition-colors disabled:opacity-60"
          >
            <Bell className="h-3.5 w-3.5 text-amber-400" />
            {busy ? 'Inawasha...' : 'Washa Arifa'}
          </button>
        )}
      </div>
    </div>
  );
}
