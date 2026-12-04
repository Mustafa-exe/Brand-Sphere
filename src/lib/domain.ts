const domainPattern = /^([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/

export function normalizeDomain(value: string): string {
  const input = value.trim()
  if (!input) return ''

  try {
    const url = new URL(input.includes('://') ? input : `https://${input}`)
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return ''
    const hostname = url.hostname.toLowerCase().replace(/\.$/, '')
    return domainPattern.test(hostname) ? hostname : ''
  } catch {
    return ''
  }
}
