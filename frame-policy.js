/** Explicit portfolio origins allowed to embed the public presentation page. */
export function frameAncestors(value = '') {
  const sources = new Set(["'self'", 'http://localhost:3000', 'http://127.0.0.1:3000', 'https://pau.narvaez.workers.dev', 'https://portafolio.pjcn.workers.dev']);
  for (const entry of value.split(',').map(item => item.trim()).filter(Boolean)) {
    let url;
    try { url = new URL(entry); }
    catch { throw new Error('PORTFOLIO_ORIGINS debe contener orígenes HTTP o HTTPS separados por comas.'); }
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.pathname !== '/' || url.search || url.hash || url.hostname.includes('*')) {
      throw new Error('PORTFOLIO_ORIGINS debe contener únicamente orígenes HTTP o HTTPS, sin rutas ni comodines.');
    }
    sources.add(url.origin);
  }
  return [...sources].join(' ');
}
