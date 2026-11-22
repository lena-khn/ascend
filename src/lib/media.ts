import { Directory, File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

// Transformation media stays on this device. Picked photos and videos are copied out of the
// picker's temporary cache into the app's private documents folder, so the OS can't purge
// them, and deleting an entry deletes the file. Nothing is uploaded anywhere.

const FOLDER = 'transformation';

function privateDir() {
  const dir = new Directory(Paths.document, FOLDER);
  if (!dir.exists) dir.create({ intermediates: true });
  return dir;
}

/** Copy a picked file into private app storage and return its new URI. Web keeps the picker URI. */
export function keepPrivately(uri: string, kind: 'image' | 'video'): string {
  if (Platform.OS === 'web') return uri;
  try {
    const ext = (uri.split('?')[0].split('.').pop() || (kind === 'video' ? 'mp4' : 'jpg')).toLowerCase().slice(0, 4);
    const dest = new File(privateDir(), `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`);
    new File(uri).copySync(dest);
    return dest.uri;
  } catch {
    return uri;
  }
}

/** Delete a private media file (only files we own in the private folder). */
export function removeMedia(uri?: string) {
  if (!uri || Platform.OS === 'web' || !uri.includes(`/${FOLDER}/`)) return;
  try { const f = new File(uri); if (f.exists) f.delete(); } catch { /* already gone */ }
}

export type Picked = { uri: string; kind: 'image' | 'video' };

/** Pick or capture one photo or short video (max 30 s). Returns null if cancelled or not allowed. */
export async function pickMedia(source: 'camera' | 'library', types: ('images' | 'videos')[] = ['images']): Promise<Picked | null> {
  const opts: ImagePicker.ImagePickerOptions = { mediaTypes: types, quality: 0.7, videoMaxDuration: 30, allowsEditing: false };
  if (source === 'camera') {
    // The camera is for photos; videos come from the library (no microphone permission needed).
    if (Platform.OS === 'web' || types.includes('videos')) return pickMedia('library', types);
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) return null;
  }
  const r = source === 'camera' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
  if (r.canceled || !r.assets[0]) return null;
  const a = r.assets[0];
  const kind = a.type === 'video' ? 'video' : 'image';
  return { uri: keepPrivately(a.uri, kind), kind };
}
