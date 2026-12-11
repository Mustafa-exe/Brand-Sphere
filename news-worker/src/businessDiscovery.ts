export async function discoverBusiness(domain: string) {
  if (!/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(domain)) {
    throw new Error('Enter a public company domain.')
  }
  const source = `https://${domain}/`
  let target = source
  let response = await fetch(target, { redirect: 'manual', signal: AbortSignal.timeout(15000) })
  for (let attempt = 0; attempt < 3 && response.status >= 300 && response.status < 400; attempt++) {
    const redirected = new URL(response.headers.get('location') || '', target)
    if (redirected.protocol !== 'https:' || ![domain, `www.${domain}`].includes(redirected.hostname)) throw new Error('Company website redirects to another domain.')
    target = redirected.href
    response = await fetch(target, { redirect: 'manual', signal: AbortSignal.timeout(15000) })
  }
  if (!response.ok) throw new Error('The company website could not be retrieved.')
  const html = (await response.text()).slice(0, 500000)
  const organizations: Record<string, unknown>[] = []
  function collect(value: unknown) {
    if (Array.isArray(value)) { value.forEach(collect); return }
    if (!value || typeof value !== 'object') return
    const record = value as Record<string, unknown>
    if (/Organization|Business|Corporation|Store|Restaurant/.test(String(record['@type']))) organizations.push(record)
    if (record['@graph']) collect(record['@graph'])
  }
  for (const match of html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try { collect(JSON.parse(match[1])) } catch { /* Ignore malformed website metadata. */ }
  }
  const organization = organizations[0] || {}
  const address = organization.address as Record<string, unknown> | undefined
  const employees = organization.numberOfEmployees as Record<string, unknown> | number | undefined
  const size = typeof employees === 'number' ? String(employees) : String(employees?.value || '')
  const links = Array.from(html.matchAll(/href=["'](https:\/\/[^"']+)["']/gi), match => match[1].replace(/&amp;/g, '&'))
  const socialProfiles: Record<string, string> = {}
  for (const link of links) {
    try {
      const url = new URL(link)
      for (const platform of ['instagram', 'facebook', 'linkedin']) {
        if (url.hostname === `${platform}.com` || url.hostname === `www.${platform}.com`) socialProfiles[platform] ||= link
      }
    } catch { /* Ignore malformed links. */ }
  }
  return {
    domain,
    company: String(organization.name || html.match(/<title[^>]*>([^<]+)/i)?.[1] || domain).slice(0, 120),
    sector: String(organization['@type'] || 'Unknown'),
    size: size || 'Unknown',
    region: address ? [address.addressLocality, address.addressRegion, address.addressCountry].filter(value => typeof value === 'string').join(', ') || 'Unknown' : 'Unknown',
    description: String(organization.description || '').slice(0, 2000),
    socialProfiles,
    source,
    discoveredAt: new Date().toISOString(),
  }
}
