import { router, usePathname } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Keyboard, Platform, Pressable, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Sheet } from '@/components/sheet';
import { Button, Row, success, tap, Txt } from '@/components/ui';
import { PREMIUM_BENEFITS, PREMIUM_PRICES } from '@/data/premium';
import { BillingError, loadPlans, purchase, restore, type PlanOffer } from '@/lib/billing';
import { decide, DEFAULT_PROMO_CONFIG, EMPTY_PROMO_STATE, PROMO_SCREENS, recordDismissed, recordShown, type PromoConfig, type PromoState } from '@/lib/promo-core';
import { loadPromoConfig, loadPromoState, promoSession, savePromoState, sellMode, trackPromo } from '@/lib/promo';
import { useAuth } from '@/lib/session';
import { useApp } from '@/store/app';
import { colors } from '@/theme';

/**
 * The automatic Premium popup for Free users (rules: src/lib/promo-core.ts, settings: the
 * 'premium_popup' row in public.remote_config). Mounted once in the root layout, above every
 * screen, but it only ever appears on a main tab screen after it has settled, never over a
 * mission, workout, timer, chat, form or payment, and at most once per app session.
 */
export function PremiumPromoHost() {
  const auth = useAuth();
  const signedIn = auth.status === 'signedIn';
  const premium = useApp((s) => !!s.profile.premium);
  const onboarded = useApp((s) => s.profile.onboarded);
  const joinedAt = useApp((s) => s.profile.joinedAt);
  const celebrating = useApp((s) => s.celebrations.length > 0);
  const pathname = usePathname();
  const sell = sellMode();

  const [cfg, setCfg] = useState<PromoConfig | null>(null);
  const cfgRef = useRef<PromoConfig | null>(null);
  const stored = useRef<PromoState | null>(null);
  const [loaded, setLoaded] = useState(0); // bumps when config/state (re)load or a new session starts
  const [open, setOpen] = useState(false);

  // Load the server config and this device's history once signed in; again on every new session.
  useEffect(() => {
    if (!signedIn) return;
    let alive = true;
    const load = () => Promise.all([loadPromoConfig(), loadPromoState()]).then(([c, s]) => {
      if (!alive) return;
      stored.current = s;
      cfgRef.current = c;
      setCfg(c);
      setLoaded((n) => n + 1);
    });
    load();
    const stop = promoSession.watch(() => cfgRef.current ?? DEFAULT_PROMO_CONFIG, load);
    return () => { alive = false; stop(); };
  }, [signedIn]);

  // Decide; if allowed, wait for the screen to settle, then check again and show.
  useEffect(() => {
    if (!cfg || !stored.current || open) return;
    const check = () => decide(cfg, stored.current!, {
      now: Date.now(), premium, signedIn, onboarded, canSell: sell !== null, joinedAt,
      onMainScreen: PROMO_SCREENS.has(pathname), busy: celebrating || Keyboard.isVisible(), shownThisSession: promoSession.shown(),
    });
    if (!check().show) return;
    const t = setTimeout(async () => {
      if (!check().show || promoSession.shown()) return;
      // Never advertise something that can't be bought right now: Google Play must return the plan.
      if (sell === 'play') { try { if (!(await loadPlans()).monthly) return; } catch { return; } if (!check().show || promoSession.shown()) return; }
      promoSession.markShown();
      stored.current = recordShown(stored.current!, Date.now());
      savePromoState(stored.current);
      trackPromo('impression', { mode: cfg.mode });
      setOpen(true);
    }, cfg.delaySeconds * 1000);
    return () => clearTimeout(t); // leaving the screen (or anything changing) cancels it
  }, [cfg, loaded, open, premium, signedIn, onboarded, joinedAt, sell, pathname, celebrating]);

  const close = useCallback((how: string) => {
    setOpen(false);
    if (how === 'upgraded') return;
    stored.current = recordDismissed(stored.current ?? EMPTY_PROMO_STATE, Date.now());
    savePromoState(stored.current);
    trackPromo('dismiss', { mode: cfg?.mode, detail: how });
  }, [cfg]);

  // Signing out, or something else navigating away (a notification link), closes it.
  const offScreen = open && (!signedIn || !PROMO_SCREENS.has(pathname));
  useEffect(() => {
    if (!offScreen) return;
    const t = setTimeout(() => close('navigated'), 0); // after the navigation commits
    return () => clearTimeout(t);
  }, [offScreen, close]);

  if (!open || offScreen || !cfg || !sell) return null;
  return <PromoSheet mode={cfg.mode} sell={sell} premium={premium} onClose={close} />;
}

type SheetProps = { mode: PromoConfig['mode']; sell: 'play' | 'test'; premium: boolean; onClose: (how: string) => void };

function PromoSheet({ mode, sell, premium, onClose }: SheetProps) {
  const [visible, setVisible] = useState(true);
  const [offer, setOffer] = useState<PlanOffer | undefined>();
  const [loadingPrice, setLoadingPrice] = useState(sell === 'play');
  const [busy, setBusy] = useState<null | 'buy' | 'restore'>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const store = Platform.OS === 'ios' ? 'the App Store' : 'Google Play';

  // Google Play's localised monthly price.
  useEffect(() => {
    if (sell !== 'play') return;
    let alive = true;
    loadPlans().then((o) => { if (alive) { setOffer(o.monthly); setLoadingPrice(false); } }, (e: Error) => { if (alive) { setError(e.message); setLoadingPrice(false); } });
    return () => { alive = false; };
  }, [sell]);

  // Became Premium some other way (restored on another screen, server sync): nothing left to sell.
  useEffect(() => { if (premium && !done && !busy) onClose('upgraded'); }, [premium, done, busy, onClose]);

  const price = offer?.price ?? (sell === 'play' ? (loadingPrice ? '…' : null) : `$${PREMIUM_PRICES.monthly}`);
  // Let the sheet animate out, then tell the host.
  const leave = (how: string) => { setVisible(false); setTimeout(() => onClose(how), 180); };
  const toPremium = () => { leave('upgraded'); router.push({ pathname: '/premium', params: { source: 'popup' } } as never); };

  const upgrade = async () => {
    trackPromo('upgrade_click', { mode });
    // Development builds without billing: the full Premium screen handles the (free) test purchase.
    if (sell === 'test' || !offer) { toPremium(); return; }
    setBusy('buy'); setError(null);
    try {
      const e = await purchase('monthly', offer);
      if (e.premium) { trackPromo('subscribed', { mode, detail: 'monthly' }); success(); setDone(true); }
      else setError(`${store} hasn’t confirmed the payment yet. Premium switches on by itself as soon as it does.`);
    } catch (e) {
      const cancelled = e instanceof BillingError && e.code === 'cancelled';
      trackPromo(cancelled ? 'purchase_cancelled' : 'purchase_failed', { mode, detail: e instanceof BillingError ? e.code : 'error' });
      if (!cancelled) setError(`${(e as Error).message} You haven’t been charged.`);
    } finally { setBusy(null); }
  };

  const doRestore = async () => {
    trackPromo('restore_click', { mode });
    setBusy('restore'); setError(null);
    try {
      const e = await restore();
      if (e?.premium) { trackPromo('restored', { mode }); success(); setDone(true); }
      else setError('No active ASCEND Premium subscription was found for this account.');
    } catch (e) { setError((e as Error).message); } finally { setBusy(null); }
  };

  if (done) {
    return (
      <Sheet visible={visible} onClose={() => leave('upgraded')} center icon="check" tone="success" eyebrow="Payment verified" title="Premium is active"
        subtitle={`Premium Insights, unlimited habits and the Sovereign collection are unlocked on every phone you sign in to. Manage it any time in ${store} → Subscriptions.`}
        footer={<Button label="Continue" onPress={() => leave('upgraded')} />} />
    );
  }

  // One offer: a headline, three plain lines, one white button, then the store terms and quiet links.
  return (
    <Sheet visible={visible} onClose={() => leave('close')} locked={!!busy} center eyebrow="ASCEND Premium"
      title="See what’s really working" accessibilityLabel="ASCEND Premium"
      footer={
        <>
          {error && <Txt v="bodyS" color={colors.danger} center>{error}</Txt>}
          <Button label={busy === 'buy' ? `Opening ${store}…` : price ? `Continue · ${price} / month` : 'See Premium'} disabled={!!busy || (sell === 'play' && loadingPrice)} onPress={upgrade} />
          <Txt v="caption" color={colors.textTertiary} center style={{ lineHeight: 16 }}>
            {sell === 'test' ? 'Test purchase, no money is charged. ' : ''}Renews monthly through {store} until you cancel. Cancel any time and keep Premium to the end of the paid month.
          </Txt>
          <Row style={{ justifyContent: 'center', flexWrap: 'wrap' }} gap={0}>
            <LinkText label="All plans" disabled={!!busy} onPress={() => { trackPromo('upgrade_click', { mode, detail: 'all_plans' }); toPremium(); }} />
            {sell === 'play' && <LinkText label={busy === 'restore' ? 'Checking…' : 'Restore purchases'} disabled={!!busy} onPress={doRestore} />}
            <LinkText label="Not now" disabled={!!busy} onPress={() => { tap(); leave('not_now'); }} />
          </Row>
        </>
      }>
      <View style={{ gap: 12, alignSelf: 'center' }}>
        {PREMIUM_BENEFITS.slice(0, 3).map((b) => (
          <Row key={b.id} gap={12}>
            <Icon name="check" size={14} color={colors.steel} />
            <Txt v="bodyM" color={colors.textSecondary}>{b.line}</Txt>
          </Row>
        ))}
      </View>
    </Sheet>
  );
}

function LinkText({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} hitSlop={6} accessibilityRole="button" style={{ minHeight: 32, paddingHorizontal: 10, justifyContent: 'center', opacity: disabled ? 0.5 : 1 }}>
      <Txt v="caption" color={colors.textSecondary}>{label}</Txt>
    </Pressable>
  );
}
