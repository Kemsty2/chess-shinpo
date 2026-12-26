import type { ProfileEntity } from '../../db/database';

/** Linked account handles, in a stable display order. */
export function profileHandles(
  profile: Pick<ProfileEntity, 'chesscomUsername' | 'lichessUsername'> | null,
): string[] {
  if (!profile) return [];
  const handles: string[] = [];
  if (profile.chesscomUsername) handles.push(`@${profile.chesscomUsername}`);
  if (profile.lichessUsername) handles.push(`@${profile.lichessUsername}`);
  return handles;
}

export function profileHandleLabel(
  profile: Pick<ProfileEntity, 'chesscomUsername' | 'lichessUsername'> | null,
): string {
  return profileHandles(profile).join(' & ');
}
