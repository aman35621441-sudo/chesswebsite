function handler(event) {
  var request = event.request;
  var headers = request.headers;
  var host = (headers.host && headers.host.value ? headers.host.value : '').toLowerCase();
  var uri = request.uri || '/';

  // Pass API requests untouched to the API origin behavior
  if (uri.startsWith('/api/')) {
    return request;
  }

  // Staging query override when previewing via *.cloudfront.net
  if (host.endsWith('.cloudfront.net') && request.querystring && request.querystring.app) {
    var app = request.querystring.app.value;
    if (app === 'landing') { request.uri = '/landing.html'; return request; }
    if (app === 'accounts') { request.uri = '/accounts.html'; return request; }
    if (app === 'admin') { request.uri = '/admin.html'; return request; }
  }

  // Preserve static files (/assets/*, /images/*, /favicon.*, /robots.txt, /sitemap.xml)
  if (
    uri.startsWith('/assets/') ||
    uri.startsWith('/images/') ||
    uri === '/favicon.svg' ||
    uri === '/robots.txt' ||
    uri === '/sitemap.xml' ||
    /\.[a-zA-Z0-9]{2,8}$/.test(uri)
  ) {
    return request;
  }

  // Host-based SPA entrypoint selection matching worker/index.ts
  if (host === 'chessknightclub.in') {
    request.uri = '/landing.html';
    return request;
  }
  if (host === 'accounts.chessknightclub.in') {
    request.uri = '/accounts.html';
    return request;
  }
  if (host === 'admin.chessknightclub.in' || uri === '/admin' || uri.startsWith('/admin/')) {
    request.uri = '/admin.html';
    return request;
  }

  // Default public SPA entrypoint (www.chessknightclub.in)
  request.uri = '/index.html';
  return request;
}
