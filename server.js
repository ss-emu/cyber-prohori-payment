import 'dotenv/config';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { db } from './db.js';
import { CATALOG } from './catalog.js';
import { providerReady, initiatePayment } from './payments.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.disable('x-powered-by');
app.use(helmet({ contentSecurityPolicy: false })); // Existing site uses inline styles/scripts.
app.use(express.json({ limit: '32kb' }));
app.use('/api/', rateLimit({ windowMs: 60_000, limit: 30, standardHeaders: 'draft-7', legacyHeaders: false }));
app.use(express.static(path.resolve(__dirname, '../public')));

const insertOrder = db.transaction(({ id, orderNumber, email, paymentMethod, amount, items }) => {
  db.prepare(`INSERT INTO orders (id, order_number, email, payment_method, amount)
    VALUES (?, ?, ?, ?, ?)`).run(id, orderNumber, email, paymentMethod, amount);
  const insertItem = db.prepare(`INSERT INTO order_items
    (order_id, product_id, product_name, unit_price, quantity, line_total)
    VALUES (?, ?, ?, ?, ?, ?)`);
  for (const item of items) insertItem.run(id, item.productId, item.name, item.price, item.quantity, item.price * item.quantity);
});

app.get('/api/health', (_req, res) => res.json({ ok: true, service: 'cyber-prohori-payments' }));

app.post('/api/orders', (req, res) => {
  const { email, paymentMethod, items } = req.body ?? {};
  if (typeof email !== 'string' || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ message: 'সঠিক ইমেইল ঠিকানা দিন।' });
  }
  if (!['bkash', 'nagad'].includes(paymentMethod)) return res.status(400).json({ message: 'bKash অথবা Nagad নির্বাচন করুন।' });
  if (!Array.isArray(items) || items.length < 1 || items.length > 30) return res.status(400).json({ message: 'কার্টে বৈধ পণ্য নেই।' });

  const normalized = [];
  let amount = 0;
  for (const row of items) {
    const product = CATALOG[row?.productId];
    const quantity = Number(row?.quantity);
    if (!product || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > 20) {
      return res.status(400).json({ message: 'কার্টের পণ্যের তথ্য সঠিক নয়।' });
    }
    amount += product.price * quantity;
    normalized.push({ productId: row.productId, name: product.name, price: product.price, quantity });
  }
  if (!Number.isSafeInteger(amount) || amount < 1 || amount > 2_000_000) return res.status(400).json({ message: 'অর্ডারের মোট মূল্য গ্রহণযোগ্য সীমার বাইরে।' });

  const id = crypto.randomUUID();
  const orderNumber = `CP-${new Date().toISOString().replace(/[-:TZ.]/g, '').slice(0, 14)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  insertOrder({ id, orderNumber, email: email.trim().toLowerCase(), paymentMethod, amount, items: normalized });
  const ready = providerReady(paymentMethod);
  return res.status(201).json({
    orderNumber,
    amount,
    currency: 'BDT',
    status: 'awaiting_gateway_setup',
    paymentReady: false,
    message: ready
      ? 'ক্রেডেনশিয়াল পাওয়া গেছে, তবে provider adapter-এ merchant API contract যুক্ত ও পরীক্ষা না হওয়া পর্যন্ত পেমেন্ট বন্ধ আছে।'
      : 'আপনার অর্ডার সংরক্ষিত হয়েছে। Merchant/Gateway account ও API credentials যুক্ত হলে পেমেন্ট চালু হবে।'
  });
});

app.post('/api/payments/:provider/initiate', async (req, res) => {
  const { provider } = req.params;
  if (!['bkash', 'nagad'].includes(provider)) return res.status(404).json({ message: 'অজানা পেমেন্ট মাধ্যম।' });
  const orderNumber = req.body?.orderNumber;
  if (typeof orderNumber !== 'string') return res.status(400).json({ message: 'অর্ডার নম্বর প্রয়োজন।' });
  const order = db.prepare('SELECT * FROM orders WHERE order_number = ? AND payment_method = ?').get(orderNumber, provider);
  if (!order) return res.status(404).json({ message: 'অর্ডার পাওয়া যায়নি।' });
  if (!providerReady(provider)) return res.status(503).json({ message: 'এই Gateway এখনো কনফিগার করা হয়নি।' });
  try {
    const result = await initiatePayment(provider, order);
    return res.json(result);
  } catch (error) {
    console.error('Payment initiation blocked:', error.message);
    return res.status(503).json({ message: 'Gateway adapter এখনো merchant specification অনুযায়ী সম্পন্ন করা হয়নি।' });
  }
});

// Callback/webhook endpoints are deliberately fail-closed until provider-specific
// signature verification and server-side payment query/execute are implemented.
app.all('/api/payments/:provider/callback', (_req, res) => res.status(501).send('Gateway callback not enabled.'));
app.all('/api/webhooks/:provider', (_req, res) => res.status(501).json({ message: 'Webhook verification is not configured.' }));

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ message: 'সার্ভারে সমস্যা হয়েছে। পরে আবার চেষ্টা করুন।' });
});

const port = Number(process.env.PORT || 3000);
app.listen(port, () => console.log(`Cyber Prohori backend listening on port ${port}`));
