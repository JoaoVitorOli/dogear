// Local test server (not part of the application). Serves three simulated sites:
//   /          Dogear (reader site)
//   /admin     Dogear Admin console
//   /conecta   Conecta Telecom, a fictional partner whose "backend" calls the partner API
// API routes (/v1, /partners, /health, /docs) are proxied to the API, so no CORS is needed.
//
// Usage: node web/server.mjs   (env: API_URL, WEB_PORT, CONECTA_API_KEY or DEV_PARTNER_API_KEY from .env)
import { createHash } from 'node:crypto';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer, request as httpRequest } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));

try {
  process.loadEnvFile(fileURLToPath(new URL('../.env', import.meta.url)));
} catch { /* no .env, rely on the environment */ }

const apiUrl = new URL(process.env.API_URL ?? `http://localhost:${process.env.PORT ?? 3000}`);
const port = Number(process.env.WEB_PORT ?? 5173);
const apiPrefixes = ['/v1', '/partners', '/health', '/docs'];

// Conecta's integration settings live only on this "server", like a real partner backend.
const conecta = {
  apiKey: process.env.CONECTA_API_KEY ?? process.env.DEV_PARTNER_API_KEY ?? '',
  source: process.env.CONECTA_API_KEY ? 'CONECTA_API_KEY' : process.env.DEV_PARTNER_API_KEY ? 'DEV_PARTNER_API_KEY (.env)' : 'none',
};

const plans = {
  'conecta-20': { name: 'Conecta 20GB', includesDogear: false },
  'conecta-50': { name: 'Conecta 50GB + Dogear', includesDogear: true },
  'conecta-ilimitado': { name: 'Conecta Ilimitado + Dogear', includesDogear: true },
};

const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
};

function sendJson(res, status, body) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
}

async function readJson(req) {
  let raw = '';
  for await (const chunk of req) { raw += chunk; }
  try { return raw ? JSON.parse(raw) : {}; } catch { return {}; }
}

function proxy(req, res) {
  const upstream = httpRequest({
    hostname: apiUrl.hostname,
    port: apiUrl.port,
    path: req.url,
    method: req.method,
    headers: { ...req.headers, host: apiUrl.host },
  }, (apiRes) => {
    res.writeHead(apiRes.statusCode ?? 502, apiRes.headers);
    apiRes.pipe(res);
  });

  upstream.on('error', (error) => sendJson(res, 502, { message: `API unreachable at ${apiUrl.origin}: ${error.message}` }));
  req.pipe(upstream);
}

async function callDogear(path, body) {
  try {
    const res = await fetch(new URL(path, apiUrl), {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': conecta.apiKey },
      body: JSON.stringify(body),
    });
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = text; }
    return { status: res.status, body: data };
  } catch (error) {
    return { status: 0, body: { message: error.message } };
  }
}

async function conectaApi(req, res, path) {
  if (path === '/conecta/api/integracao' && req.method === 'GET') {
    return sendJson(res, 200, {
      configured: Boolean(conecta.apiKey),
      lastFour: conecta.apiKey.slice(-4),
      prefix: conecta.apiKey.slice(0, 8),
      source: conecta.source,
      apiUrl: apiUrl.origin,
    });
  }

  if (path === '/conecta/api/integracao' && req.method === 'PUT') {
    const { apiKey } = await readJson(req);
    if (typeof apiKey !== 'string' || apiKey.trim().length < 10) {
      return sendJson(res, 400, { message: 'Chave inválida.' });
    }
    conecta.apiKey = apiKey.trim();
    conecta.source = 'manual (memória do servidor)';
    return sendJson(res, 200, { configured: true, lastFour: conecta.apiKey.slice(-4) });
  }

  if (path === '/conecta/api/assinaturas' && req.method === 'POST') {
    const { name, email, plan: planId } = await readJson(req);
    const plan = plans[planId];

    if (!plan || typeof email !== 'string' || !email.includes('@') || typeof name !== 'string' || !name.trim()) {
      return sendJson(res, 400, { result: 'invalid', message: 'Preencha nome, e-mail e plano.' });
    }

    const orderId = `CN-${Date.now().toString(36).toUpperCase()}`;
    if (!plan.includesDogear) {
      return sendJson(res, 201, { result: 'subscribed', orderId, plan: plan.name });
    }

    // Stable customer id per e-mail, like a partner's own CRM id.
    const externalCustomerId = `CNT-${createHash('sha256').update(email.trim().toLowerCase()).digest('hex').slice(0, 12)}`;
    const dogear = await callDogear('/partners/v1/entitlements', { email, name: name.trim(), externalCustomerId });

    const result = dogear.status === 201 ? 'granted'
      : dogear.status === 409 && /active entitlement/i.test(dogear.body?.message ?? '') ? 'already_active'
        : dogear.status === 401 ? 'integration_error'
          : dogear.status === 400 ? 'invalid'
            : 'dogear_unavailable';

    console.log(`[conecta] order ${orderId} ${email} -> Dogear ${dogear.status || 'ERR'} (${result})`);
    return sendJson(res, 201, { result, orderId, plan: plan.name, externalCustomerId, dogear });
  }

  return sendJson(res, 404, { message: 'Not found' });
}

function resolveFile(pathname) {
  const clean = normalize(join(root, decodeURIComponent(pathname)));
  if (!clean.startsWith(root)) { return null; }

  const candidates = extname(clean) ? [clean] : [`${clean}.html`, join(clean, 'index.html')];
  return candidates.find((file) => existsSync(file) && statSync(file).isFile() && !file.endsWith('.mjs')) ?? null;
}

createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://local');

  if (apiPrefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))) {
    return proxy(req, res);
  }

  if (pathname.startsWith('/conecta/api/')) {
    return conectaApi(req, res, pathname);
  }

  const file = resolveFile(pathname);
  if (!file) {
    res.writeHead(404, { 'content-type': 'text/html; charset=utf-8' });
    res.end('<h1>404</h1><p><a href="/">Voltar ao Dogear</a></p>');
    return;
  }

  res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' });
  createReadStream(file).pipe(res);
}).listen(port, () => {
  console.log(`Dogear web on http://localhost:${port}  (admin: /admin, partner: /conecta) -> API ${apiUrl.origin}`);
  console.log(`Conecta integration key: ${conecta.apiKey ? `…${conecta.apiKey.slice(-4)} from ${conecta.source}` : 'not configured'}`);
});
