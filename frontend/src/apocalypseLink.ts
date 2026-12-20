/// <reference types="vite/client" />
const raw = import.meta.env.VITE_APOCALYPSE_URL || (import.meta.env.DEV ? 'http://localhost:5174' : '')
function getOrigin(): string {
  try {
    const url = new URL(raw)
    if(url.username || url.password || url.pathname !== '/' || url.search || url.hash) return ''
    if(url.protocol==='https:' || (import.meta.env.DEV && url.protocol==='http:' && ['localhost','127.0.0.1'].includes(url.hostname))) return url.origin
  } catch { /* Not configured */ }
  return ''
}
export const apocalypseUrl = getOrigin()
