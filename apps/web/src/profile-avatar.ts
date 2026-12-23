import { db } from './db'

export const PROFILE_AVATAR_UPDATED = 'marvelverse:profile-avatar-updated'

export async function createProfileAvatarSignedUrl(userId: string, objectPath: string, expiresIn = 60 * 60) {
  const path = objectPath.trim()
  if (!path || path.startsWith('/') || /^https?:\/\//i.test(path) || path.startsWith('user-avatars/')) {
    throw new Error('profiles.avatar_path must contain a bucket-relative Storage object path.')
  }
  if (!path.startsWith(`${userId}/`)) {
    throw new Error('The avatar object path does not belong to the currently authenticated user.')
  }

  const { data: { user }, error: authError } = await db.auth.getUser()
  if (authError) throw new Error(`Could not verify the session before signing the avatar URL: ${authError.message}`)
  if (!user || user.id !== userId) throw new Error('The authenticated session does not own this avatar object.')

  const { data, error } = await db.storage.from('user-avatars').createSignedUrl(path, expiresIn)
  if (error) {
    const detail = [error.message, (error as any).statusCode, (error as any).error].filter(Boolean).join(' | ')
    console.error('[MARVELVERSE avatar] signed URL failed', {
      project: import.meta.env.VITE_SUPABASE_URL ? new URL(import.meta.env.VITE_SUPABASE_URL).host : 'unconfigured',
      bucket: 'user-avatars',
      objectPath: path,
      userId,
      statusCode: (error as any).statusCode ?? null,
      detail,
    })
    throw new Error(`Could not sign avatar object ${path} in user-avatars: ${detail}`)
  }
  return data.signedUrl
}

export async function resolveProfileAvatar(userId: string, legacyPath?: string | null, legacyUrl?: string | null) {
  const { data: profile, error: profileError } = await db
    .from('profiles')
    .select('avatar_path')
    .eq('id', userId)
    .maybeSingle()

  // Existing installs may still have avatar data only in Auth metadata. Keep
  // that fallback until the profile row is present in the new schema.
  if (profileError || !profile) {
    if (legacyPath) {
      try { return await createProfileAvatarSignedUrl(userId, legacyPath) }
      catch { return legacyUrl ?? '' }
    }
    return legacyUrl ?? ''
  }

  if (!profile.avatar_path) return ''
  try { return await createProfileAvatarSignedUrl(userId, profile.avatar_path) }
  catch { return '' }
}
