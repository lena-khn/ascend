// Public pages the store listing and the app both point to.
import * as WebBrowser from 'expo-web-browser';

export const SITE = 'https://ascend-website-wheat.vercel.app';
export const LEGAL = {
  privacy: `${SITE}/app-privacy`,
  terms: `${SITE}/terms`,
} as const;

/** Opens a legal page in an in-app browser sheet (keeps the person inside ASCEND). */
export const openLegal = (page: keyof typeof LEGAL) => { WebBrowser.openBrowserAsync(LEGAL[page]).catch(() => {}); };
