const TMDB_IMAGE_BASE = 'https://image.tmdb.org/t/p'

export function imageUrl(path?: string | null, width = 'w780') {
  const value = path?.trim()
  if (!value) return ''
  if (/^https?:\/\//i.test(value)) return value
  if (value.startsWith('/')) return `${TMDB_IMAGE_BASE}/${width}${value}`
  return ''
}
