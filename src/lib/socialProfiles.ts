export type SocialPlatform = 'instagram' | 'facebook' | 'linkedin'

export type SocialProfiles = Partial<Record<SocialPlatform, string>>

const profileHosts: Record<SocialPlatform, Set<string>> = {
  instagram: new Set(['instagram.com', 'www.instagram.com']),
  facebook: new Set(['facebook.com', 'www.facebook.com', 'm.facebook.com', 'fb.com']),
  linkedin: new Set(['linkedin.com', 'www.linkedin.com']),
}

export function normalizeSocialProfile(value: string, platform: SocialPlatform): string {
  const input = value.trim()
  if (!input) return ''

  try {
    const url = new URL(input.includes('://') ? input : `https://${input}`)
    if (
      (url.protocol !== 'https:' && url.protocol !== 'http:') ||
      url.username ||
      url.password ||
      url.port ||
      !profileHosts[platform].has(url.hostname.toLowerCase())
    ) return ''

    const segments = url.pathname.split('/').filter(Boolean)
    if (!segments.length) return ''
    if (platform === 'instagram' && segments.length !== 1) return ''
    if (platform === 'facebook' && segments[0].toLowerCase() === 'profile.php') {
      const id = url.searchParams.get('id')
      return id && /^\d+$/.test(id) ? `https://www.facebook.com/profile.php?id=${id}` : ''
    }

    const allowedPath = platform === 'linkedin'
      ? segments[0] === 'company' || segments[0] === 'in'
      : platform === 'facebook'
        ? !['groups', 'watch', 'events', 'marketplace'].includes(segments[0].toLowerCase())
        : /^[A-Za-z0-9._]{1,30}$/.test(segments[0])
    if (!allowedPath) return ''

    const hostname = platform === 'facebook' ? 'www.facebook.com' : url.hostname.toLowerCase().replace(/^www\./, '')
    return `https://${hostname}/${segments.map(encodeURIComponent).join('/')}`
  } catch {
    return ''
  }
}
