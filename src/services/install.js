/**
 * Install the PMS as an app.
 *
 * Chrome and Edge (Android, Windows, macOS) raise `beforeinstallprompt`; we hold
 * on to it and show an "Install app" row that opens the native prompt. iOS has no
 * prompt: Safari installs through Share → Add to Home Screen, so there we show
 * the steps instead. Once installed (standalone display mode) the row disappears.
 */
import { useEffect, useSyncExternalStore } from 'react';

let deferred = null; // the BeforeInstallPromptEvent, if the browser offered one
const listeners = new Set();
const emit = () => listeners.forEach((l) => l());

const isStandalone = () => typeof window !== 'undefined'
  && (window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true);

// Any iOS browser: since iOS 16.4 Chrome, Edge and Firefox can add to the Home Screen from their Share menu too.
const isIos = () => typeof navigator !== 'undefined'
  && (/iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

const isAndroid = () => typeof navigator !== 'undefined' && /android/i.test(navigator.userAgent);

/** A touch phone or tablet of any make; the fallback when the user agent says nothing useful. */
const isTouchDevice = () => typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;

/** Which install path this browser takes: 'prompt' (native), 'ios' (Safari steps), 'android' (Chrome menu steps) or null. */
export function installPath() {
  if (deferred) return 'prompt';
  if (isIos()) return 'ios';
  if (isAndroid()) return 'android';
  return null;
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e;
    emit();
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    emit();
  });
}

let cached = null;
const compute = () => {
  const installed = isStandalone();
  return {
    installed,
    /** true when there is something to offer: a native prompt, iOS steps, or Android (Chrome menu) steps */
    available: !installed && (Boolean(deferred) || isIos() || isAndroid() || isTouchDevice()),
    ios: isIos(),
    android: isAndroid(),
    canPrompt: Boolean(deferred),
  };
};
const snapshot = () => {
  const next = compute();
  if (!cached || cached.installed !== next.installed || cached.available !== next.available || cached.canPrompt !== next.canPrompt) cached = next;
  return cached;
};
const subscribe = (l) => { listeners.add(l); return () => listeners.delete(l); };

/** Opens the native install prompt. Resolves 'accepted' | 'dismissed' | 'unavailable'. */
export async function promptInstall() {
  if (!deferred) return 'unavailable';
  const ev = deferred;
  try {
    await ev.prompt(); // rejects without a user gesture; the event stays usable for the next tap
  } catch {
    return 'unavailable';
  }
  deferred = null;
  emit();
  const choice = await ev.userChoice.catch(() => ({ outcome: 'dismissed' }));
  return choice.outcome;
}

export function useInstall() {
  const state = useSyncExternalStore(subscribe, snapshot, snapshot);
  // display-mode can change after launch (opened from the home screen); re-check once mounted
  useEffect(() => {
    const mq = window.matchMedia?.('(display-mode: standalone)');
    if (!mq) return undefined;
    const onChange = () => emit();
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);
  return state;
}

/** Registers the service worker in production builds only (dev would cache Vite's module graph). */
export function registerServiceWorker() {
  if (!import.meta.env.PROD || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => undefined);
  });
}

/**
 * Reload the installed app. A home-screen app has no address bar and no pull-to-refresh, so this is the
 * only way to pick up a new build: ask the service worker to check for one, then reload the page.
 */
export async function reloadApp() {
  try {
    const reg = await navigator.serviceWorker?.getRegistration?.('/');
    await reg?.update?.();
  } catch { /* no worker here */ }
  window.location.reload();
}
