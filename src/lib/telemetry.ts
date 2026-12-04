// Usage analytics and error reports, sent to ASCEND's own Supabase (tables in
// supabase/migrations/20261209000000_app_telemetry.sql). Rules for what may leave the phone are in
// src/lib/telemetry-core.ts: event names, screen names without ids, small codes and numbers only.
//
//   track('habit_complete', { from: 'home' })   — usage (off when the person switches it off)
//   reportError(error, { fatal: true })          — errors (always on; messages are scrubbed)
//
// Events wait in a small queue and go up in batches every 20 s, when the app goes to the background,
// and only while someone is signed in. Nothing here may ever throw or slow the app down.
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { usePathname } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';

import { supabase } from '@/lib/supabase';
import { cleanProps, isEventName, screenName, scrubError } from '@/lib/telemetry-core';

const OFF_KEY = 'ascend-analytics-off';
const MAX_QUEUE = 300;
const FLUSH_MS = 20_000;
const SESSION_GAP_MS = 30 * 60_000;

type Ev = { name: string; props: Record<string, unknown>; session: string; app_version: string; platform: string; at: string };
type Er = { message: string; stack: string | null; fatal: boolean; screen: string | null; app_version: string; platform: string; at: string };

const version = `${Constants.expoConfig?.version ?? '?'}${Constants.expoConfig?.android?.versionCode ? `+${Constants.expoConfig.android.versionCode}` : ''}`;
const platform = Platform.OS === 'ios' || Platform.OS === 'android' ? Platform.OS : 'web';
let events: Ev[] = [];
let errors: Er[] = [];
let uid: string | null = null;
let off: boolean | null = null; // null = not read yet
let session = newSession();
let lastActive = Date.now();
let lastScreen: string | null = null;
let timer: ReturnType<typeof setInterval> | null = null;
let flushing = false;

function newSession() { return Math.random().toString(36).slice(2, 12); }

async function isOff() {
  if (off === null) off = (await AsyncStorage.getItem(OFF_KEY).catch(() => null)) === '1';
  return off;
}

/** Record a usage event. Silently does nothing if analytics are off or the name is invalid. */
export function track(name: string, props: Record<string, unknown> = {}) {
  if (!isEventName(name) || off === true) return;
  events.push({ name, props: cleanProps(props), session, app_version: version, platform, at: new Date().toISOString() });
  if (events.length > MAX_QUEUE) events = events.slice(-MAX_QUEUE);
}

/** Record an error. Messages are scrubbed of emails, ids and tokens. Never throws. */
export function reportError(e: unknown, opts: { fatal?: boolean } = {}) {
  try {
    const err = e instanceof Error ? e : new Error(typeof e === 'string' ? e : JSON.stringify(e)?.slice(0, 300) ?? 'Unknown error');
    const message = scrubError(`${err.name && err.name !== 'Error' ? `${err.name}: ` : ''}${err.message || 'Unknown error'}`) || 'Unknown error';
    // Don't send the same error twice in a row (render loops).
    if (errors.at(-1)?.message === message) return;
    errors.push({ message, stack: err.stack ? scrubError(err.stack).slice(0, 8000) : null, fatal: !!opts.fatal, screen: lastScreen, app_version: version, platform, at: new Date().toISOString() });
    if (errors.length > 50) errors = errors.slice(-50);
    if (opts.fatal) flush().catch(() => {});
  } catch { /* never let error reporting cause an error */ }
}

async function flush() {
  if (!supabase || !uid || flushing) return;
  flushing = true;
  try {
    if (errors.length) {
      const batch = errors.splice(0, 20);
      const { error } = await supabase.from('app_errors').insert(batch);
      if (error && !/relation|does not exist|schema cache/i.test(error.message)) errors.unshift(...batch); // retry later (unless the table isn't there yet)
    }
    if (events.length && !(await isOff())) {
      const batch = events.splice(0, 100);
      const { error } = await supabase.from('app_events').insert(batch);
      if (error && !/relation|does not exist|schema cache/i.test(error.message)) events.unshift(...batch);
    } else if (await isOff()) events = [];
  } catch { /* offline: keep the queue for next time */ } finally { flushing = false; }
}

/** Analytics switch for Settings. Errors are still reported (they hold no personal content). */
export function useAnalyticsEnabled(): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState(off !== true);
  useEffect(() => { isOff().then((v) => setOn(!v)); }, []);
  return [on, (v: boolean) => {
    off = !v;
    setOn(v);
    if (!v) events = [];
    AsyncStorage.setItem(OFF_KEY, v ? '0' : '1').catch(() => {});
  }];
}

/** Forget queued data when someone logs out, so it can never be sent as the next account. */
export function clearTelemetry() { events = []; errors = []; uid = null; }

/** Catch errors the app didn't handle (native and web), report them, then behave as before. */
function installGlobalHandlers() {
  const g = globalThis as unknown as { ErrorUtils?: { getGlobalHandler(): (e: unknown, fatal?: boolean) => void; setGlobalHandler(h: (e: unknown, fatal?: boolean) => void): void } };
  if (g.ErrorUtils) {
    const prev = g.ErrorUtils.getGlobalHandler();
    g.ErrorUtils.setGlobalHandler((e, fatal) => { reportError(e, { fatal }); prev(e, fatal); });
  }
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    window.addEventListener('error', (ev) => reportError(ev.error ?? ev.message));
    window.addEventListener('unhandledrejection', (ev) => reportError(ev.reason));
  }
}

let installed = false;
/**
 * Mounted once in the root layout: installs the error handlers, records app opens and screens,
 * and sends queued data while `userId` is signed in.
 */
export function useTelemetry(userId: string | null) {
  const path = usePathname();
  useEffect(() => {
    if (installed) return;
    installed = true;
    installGlobalHandlers();
    isOff().then(() => track('app_open', { cold: true }));
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') {
        if (Date.now() - lastActive > SESSION_GAP_MS) { session = newSession(); track('app_open', { cold: false }); }
        lastActive = Date.now();
      } else { lastActive = Date.now(); flush().catch(() => {}); }
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    uid = userId;
    if (!userId) return;
    flush().catch(() => {});
    timer = setInterval(() => { flush().catch(() => {}); }, FLUSH_MS);
    return () => { if (timer) clearInterval(timer); timer = null; };
  }, [userId]);

  useEffect(() => {
    const s = screenName(path || '/');
    if (s === lastScreen) return;
    lastScreen = s;
    track('screen', { screen: s });
  }, [path]);
}
