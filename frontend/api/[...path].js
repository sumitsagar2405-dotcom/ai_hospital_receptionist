import http from 'node:http';
import https from 'node:https';

const DEFAULT_BACKEND_URL = 'https://vapi-hospital-receptionist-api.onrender.com';

export default async function handler(req, res) {
  const backendBase = (process.env.BACKEND_URL || DEFAULT_BACKEND_URL).replace(/\/+$/, '');
  const pathSegments = Array.isArray(req.query.path)
    ? req.query.path.join('/')
    : req.query.path || '';
  const targetUrl = new URL(`${backendBase}/${pathSegments}`);

  // Forward any extra query parameters
  for (const [key, value] of Object.entries(req.query)) {
    if (key === 'path') continue;
    if (Array.isArray(value)) {
      value.forEach((v) => targetUrl.searchParams.append(key, v));
    } else if (value !== undefined) {
      targetUrl.searchParams.set(key, String(value));
    }
  }

  // Read raw request body
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(chunk);
  }
  const rawBody = Buffer.concat(chunks);

  // Browser fetch cannot send a body on GET; translate POST /list_appointments -> GET with JSON body
  const forwardMethod =
    pathSegments === 'list_appointments' && req.method === 'POST' ? 'GET' : req.method;

  const client = targetUrl.protocol === 'https:' ? https : http;
  const headers = {
    Accept: 'application/json',
  };

  if (rawBody.length > 0) {
    headers['Content-Type'] = req.headers['content-type'] || 'application/json';
    headers['Content-Length'] = rawBody.length;
  }

  await new Promise((resolve) => {
    const proxyReq = client.request(
      targetUrl,
      {
        method: forwardMethod,
        headers,
      },
      (proxyRes) => {
        const resChunks = [];
        proxyRes.on('data', (c) => resChunks.push(c));
        proxyRes.on('end', () => {
          const responseBuffer = Buffer.concat(resChunks);
          res.statusCode = proxyRes.statusCode || 502;
          if (proxyRes.headers['content-type']) {
            res.setHeader('Content-Type', proxyRes.headers['content-type']);
          }
          res.end(responseBuffer);
          resolve();
        });
      }
    );

    proxyReq.on('error', (err) => {
      res.statusCode = 502;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ detail: `Upstream error: ${err.message}` }));
      resolve();
    });

    if (rawBody.length > 0) {
      proxyReq.write(rawBody);
    }
    proxyReq.end();
  });
}
