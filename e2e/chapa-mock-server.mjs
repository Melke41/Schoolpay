import http from 'node:http';
import crypto from 'node:crypto';

/**
 * Lightweight Chapa HTTP boundary mock server for Playwright E2E against docker-compose.
 * Configure backend with:
 *   CHAPA_BASE_URL=http://host.docker.internal:4010/v1
 *   CHAPA_WEBHOOK_SECRET=e2e_chapa_webhook_secret
 */
const PORT = Number(process.env.CHAPA_MOCK_PORT || 4010);
const WEBHOOK_SECRET = process.env.CHAPA_WEBHOOK_SECRET || 'e2e_chapa_webhook_secret';
const BACKEND_WEBHOOK_URL = process.env.BACKEND_WEBHOOK_URL || 'http://localhost:8080/api/payments/webhook/chapa';
const FRONTEND_BASE_URL = process.env.E2E_BASE_URL || 'http://localhost:3000';

const transactions = new Map();

function signPayload(payload) {
  return crypto.createHmac('sha256', WEBHOOK_SECRET).update(payload).digest('hex');
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://127.0.0.1:${PORT}`);

  if (req.method === 'POST' && url.pathname === '/v1/transaction/initialize') {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    transactions.set(body.tx_ref, { ...body, status: 'pending' });

    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        message: 'Hosted Link',
        status: 'success',
        data: {
          checkout_url: `http://127.0.0.1:${PORT}/checkout/${encodeURIComponent(body.tx_ref)}`,
        },
      }),
    );
    return;
  }

  if (req.method === 'GET' && url.pathname.startsWith('/v1/transaction/verify/')) {
    const txRef = decodeURIComponent(url.pathname.replace('/v1/transaction/verify/', ''));
    const tx = transactions.get(txRef);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        message: 'Payment details',
        status: 'success',
        data: {
          tx_ref: txRef,
          amount: tx?.amount || '0',
          currency: 'ETB',
          status: tx?.status || 'success',
          reference: `CHAPA-MOCK-${txRef}`,
        },
      }),
    );
    return;
  }

  if (req.method === 'GET' && url.pathname.startsWith('/checkout/')) {
    const txRef = decodeURIComponent(url.pathname.replace('/checkout/', ''));
    const tx = transactions.get(txRef) || { amount: '2050.00' };
    tx.status = 'success';
    transactions.set(txRef, tx);

    const webhookBody = JSON.stringify({
      event: 'charge.success',
      status: 'success',
      tx_ref: txRef,
      amount: String(tx.amount),
      currency: 'ETB',
      reference: `CHAPA-MOCK-${txRef}`,
    });

    await fetch(BACKEND_WEBHOOK_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-chapa-signature': signPayload(webhookBody),
      },
      body: webhookBody,
    }).catch(() => {});

    res.writeHead(302, {
      Location: `${FRONTEND_BASE_URL}/parent/payment/result?txRef=${encodeURIComponent(txRef)}&status=success`,
    });
    res.end();
    return;
  }

  res.writeHead(404);
  res.end('Not Found');
});

server.listen(PORT, () => {
  console.log(`Chapa HTTP boundary mock listening on http://127.0.0.1:${PORT}`);
});
