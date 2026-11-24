// Feature switches.
// Test purchases are only for development builds without Google Play billing. Google Play requires
// real Play Billing for digital subscriptions: when billing is on (src/lib/billing.ts) the real
// purchase flow is used and test purchases are never offered; when it is off, store builds show
// Premium as "coming soon".
export const TEST_PURCHASES = __DEV__ || process.env.EXPO_PUBLIC_PREMIUM_TEST === '1';
