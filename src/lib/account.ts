// Account deletion helpers.
//
// delete_my_account() removes the auth user, and every table row cascades with it. Uploaded files
// in Storage don't cascade, so we remove the person's own files first (the storage policies let
// each user delete only files under their own folder). Best effort: a failure here never blocks
// the account deletion itself.
import { supabase } from '@/lib/supabase';

async function removeFolder(bucket: string, folder: string) {
  if (!supabase) return;
  // list() returns at most `limit` entries per call; keep going until the folder is empty.
  for (let round = 0; round < 50; round++) {
    const { data, error } = await supabase.storage.from(bucket).list(folder, { limit: 100 });
    if (error || !data?.length) return;
    const files = data.filter((f) => f.id).map((f) => `${folder}/${f.name}`);
    if (!files.length) return;
    const { error: e2 } = await supabase.storage.from(bucket).remove(files);
    if (e2) return;
  }
}

/** Deletes the signed-in person's uploads: profile pictures, post photos/videos, chat files. */
export async function deleteMyFiles(uid: string) {
  if (!supabase) return;
  const { data: convs } = await supabase.from('conversation_members').select('conversation_id').eq('user_id', uid);
  await Promise.allSettled([
    removeFolder('avatars', uid),
    removeFolder('post-media', uid),
    ...((convs ?? []) as { conversation_id: string }[]).map((c) => removeFolder('dm-media', `${c.conversation_id}/${uid}`)),
  ]);
}
