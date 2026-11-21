// Feature switches.
// Test purchases are only for development builds. Google Play requires real Play Billing for
// digital subscriptions, so store builds show Premium as "coming soon" until billing is connected.
export const TEST_PURCHASES = __DEV__ || process.env.EXPO_PUBLIC_PREMIUM_TEST === '1';
