// Push notifications when the app is closed. The phone gets an Expo push token, which we store on
// the server (only for this account). The server queues pushes; the `push` Edge Function sends
// them. Chat pushes only ever say "New message" — never who sent it or what it says.
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { router } from 'expo-router';
import { Platform } from 'react-native';

import { supabase } from '@/lib/supabase';

const KEY = 'ascend-push-token';

/** Ask permission (only when the person turns push on) and register this phone. */
export async function registerForPush(ask = false): Promise<'on' | 'denied' | 'unsupported' | 'unavailable'> {
  if (Platform.OS === 'web' || !Device.isDevice || !supabase) return 'unsupported';
  // Android push tokens need Firebase Cloud Messaging (google-services.json in the build). Until a
  // build ships with it, say so plainly instead of showing Firebase's internal error.
  if (Platform.OS === 'android' && !Constants.expoConfig?.android?.googleServicesFile) return 'unavailable';
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('community', { name: 'Community', importance: AndroidImportance.HIGH });
  }
  let perm = await Notifications.getPermissionsAsync();
  if (!perm.granted && ask) perm = await Notifications.requestPermissionsAsync();
  if (!perm.granted) return 'denied';
  const projectId = Constants.expoConfig?.extra?.eas?.projectId as string | undefined;
  let token: string;
  try {
    token = (await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined)).data;
  } catch (e) {
    if (/firebase|fcm|google play services/i.test((e as Error).message)) return 'unavailable';
    throw new Error('Couldn’t turn on push notifications right now. Check your connection and try again.');
  }
  const { error } = await supabase.rpc('register_push_token', { p_token: token, p_platform: Platform.OS });
  if (error) throw new Error(error.message);
  await AsyncStorage.setItem(KEY, token);
  return 'on';
}

/** Stop pushes to this phone for this account (sign-out). */
export async function unregisterPush() {
  const token = await AsyncStorage.getItem(KEY);
  if (token && supabase) await supabase.rpc('unregister_push_token', { p_token: token });
  await AsyncStorage.removeItem(KEY);
}

/** Where a tapped push should open. */
export function openFromPush(data: Record<string, unknown> | undefined) {
  if (!data) return;
  const d = (data.data ?? {}) as Record<string, string>;
  switch (data.kind) {
    case 'message': return router.push(`/dm/${data.conversation_id}` as never);
    case 'friend_request': return router.push('/friends' as never);
    case 'comment': case 'reaction': return router.push(`/activity/${d.activity_id}` as never);
    case 'reply': return router.push((d.activity_id ? `/activity/${d.activity_id}` : `/server/${d.room}`) as never);
    case 'mention': return router.push((String(d.room ?? '').startsWith('event:') ? `/event/${String(d.room).slice(6)}` : `/server/${d.room}`) as never);
    case 'group_added': return router.push(`/dm/${d.conversation_id}` as never);
    case 'challenge_invite': case 'challenge_complete': return router.push(`/event/${d.event_id}` as never);
    case 'guild_invite': case 'guild_request': return router.push(`/guild/${d.guild_id}` as never);
    case 'server_request': case 'server_accept': return router.push(`/server/${d.server_id}` as never);
    case 'rank_up': case 'rank_passed': return router.push('/leaderboard' as never);
    case 'moderation': case 'appeal': return router.push('/safety' as never);
    default: return router.push('/notifications' as never);
  }
}
