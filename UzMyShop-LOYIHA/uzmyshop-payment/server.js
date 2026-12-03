'use strict';
/* UzMyShop — xavfsiz to'lov tasdiqlash serveri (Node.js, tashqi kutubxonasiz) */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

/* .env ni o‘qish (faqat lokal uchun; bulut platformalarda Variables ustunlik qiladi) */
try {
  const txt = fs.readFileSync(path.join(__dirname, '.env'), 'utf8');
  for (const line of txt.split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].trim();
  }
} catch {}

const PORT = +(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';
const ORIGIN = process.env.PUBLIC_ORIGIN || '*';
const PAYME_ID = process.env.PAYME_ID || '';
const PAYME_KEY = process.env.PAYME_KEY || '';
const CLICK_ID = process.env.CLICK_ID || '';
const CLICK_KEY = process.env.CLICK_KEY || '';
const CLICK_SERVICE_ID = process.env.CLICK_SERVICE_ID || CLICK_ID || '';
const CLICK_MERCHANT_ID = process.env.CLICK_MERCHANT_ID || '';
const CLICK_MERCHANT_USER_ID = process.env.CLICK_MERCHANT_USER_ID || '';
const CLICK_SECRET_KEY = process.env.CLICK_SECRET_KEY || CLICK_KEY || '';
const APP_ORIGIN = (process.env.APP_ORIGIN || (ORIGIN !== '*' ? ORIGIN : '')).replace(/\/$/, '');
const WEBHOOK_SECRET = process.env.WEBHOOK_SECRET || '';
const SMS_FORWARD_KEY = process.env.SMS_FORWARD_KEY || '';
const SUPABASE_URL = (process.env.SUPABASE_URL || '').replace(/\/$/, '');
const SUPABASE_KEY = process.env.SUPABASE_KEY || '';
const SUPABASE_BUCKET = process.env.SUPABASE_BUCKET || 'product-images';
const ADMIN_KEY = process.env.ADMIN_KEY || '';
const TELEGRAM_TOKEN = process.env.TELEGRAM_TOKEN || '';
let TELEGRAM_CHAT_ID = process.env.TELEGRAM_CHAT_ID || '';
const DATA_FILE = path.join(__dirname, 'data', 'orders.json');
const PRODUCTS_FILE = path.join(__dirname, 'products.json');
const POINTS_FILE = path.join(__dirname, 'points.json');
const MAP_META_FILE = path.join(__dirname, 'mapMeta.json');
const HTML_FILE = path.join(__dirname, 'index.html');

const products = JSON.parse(fs.readFileSync(PRODUCTS_FILE, 'utf8'));
let points = loadPoints();
const mapMeta = loadMapMeta();
let orders = loadOrders();

function loadMapMeta() {
  try {
    const m = JSON.parse(fs.readFileSync(MAP_META_FILE, 'utf8'));
    return {
      center: Array.isArray(m.center) ? m.center : [41.35, 64.55],
      zoom: +m.zoom || 6,
      defaultUserCoords: Array.isArray(m.defaultUserCoords) ? m.defaultUserCoords : [40.752, 72.125],
      regions: Array.isArray(m.regions) ? m.regions : [],
      districts: Array.isArray(m.districts) ? m.districts : [],
    };
  } catch { return { center: [41.35, 64.55], zoom: 6, defaultUserCoords: [40.752, 72.125], regions: [], districts: [] }; }
}

function loadPoints() {
  try { return JSON.parse(fs.readFileSync(POINTS_FILE, 'utf8')); } catch { return []; }
}
function savePoints() {
  const tmp = POINTS_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(points, null, 2));
  fs.renameSync(tmp, POINTS_FILE);
}
function loadOrders() {
  try { return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')); } catch { return {}; }
}
function persist() {
  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
  const tmp = DATA_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(orders, null, 2));
  fs.renameSync(tmp, DATA_FILE);
}
function saveProducts() {
  const tmp = PRODUCTS_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(products, null, 2));
  fs.renameSync(tmp, PRODUCTS_FILE);
}
function send(res, status, obj, headers = {}) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': ORIGIN,
    'Access-Control-Allow-Headers': 'Content-Type, X-Signature, X-Timestamp, Authorization, X-Admin-Key',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    ...headers,
  });
  res.end(JSON.stringify(obj));
}
function sendHtml(res, html) {
  res.writeHead(200, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
  });
  res.end(html);
}
function readBody(req, limit = 65536) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', c => {
      raw += c;
      if (raw.length > limit) { reject(new Error('too large')); req.destroy(); }
    });
    req.on('end', () => resolve(raw));
    req.on('error', reject);
  });
}
function json(raw) { try { return JSON.parse(raw || '{}'); } catch { return null; } }
function parseBody(raw, contentType = '') {
  if (/application\/json/i.test(contentType)) return json(raw) || {};
  if (!raw) return {};
  try { return Object.fromEntries(new URLSearchParams(raw)); }
  catch { return json(raw) || {}; }
}
function clickSign(body, action) {
  const base = `${body.click_trans_id || ''}${body.service_id || ''}${CLICK_SECRET_KEY}${body.merchant_trans_id || ''}`;
  const mid = action === 1 ? String(body.merchant_prepare_id || '') : '';
  const src = base + mid + `${body.amount || ''}${action}${body.sign_time || ''}`;
  return crypto.createHash('md5').update(src).digest('hex');
}
function clickCheckoutUrl(o, req) {
  if (!CLICK_SERVICE_ID || !CLICK_MERCHANT_ID) return '';
  const proto = String(req.headers['x-forwarded-proto'] || (ORIGIN.startsWith('https') ? 'https' : 'http')).split(',')[0].trim();
  const host = req.headers['host'];
  const base = APP_ORIGIN || (host ? `${proto}://${host}` : '');
  const q = new URLSearchParams({
    service_id: String(CLICK_SERVICE_ID),
    merchant_id: String(CLICK_MERCHANT_ID),
    amount: Number(o.amount).toFixed(2),
    transaction_param: o.id,
    return_url: `${base}/?order=${encodeURIComponent(o.id)}`,
  });
  if (CLICK_MERCHANT_USER_ID) q.set('merchant_user_id', CLICK_MERCHANT_USER_ID);
  return `https://my.click.uz/services/pay?${q}`;
}
function eq(a, b) {
  const x = Buffer.from(String(a || '')), y = Buffer.from(String(b || ''));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}
function hmac(raw, secret) {
  return crypto.createHmac('sha256', secret).update(raw).digest('hex');
}
function checkWebhook(req, raw) {
  if (!WEBHOOK_SECRET) return true; // provayder panelida imzo yo'q bo'lsa
  const sig = req.headers['x-signature'] || '';
  const ts = +(req.headers['x-timestamp'] || 0);
  if (!sig || !ts || Math.abs(Date.now() - ts) > 300000) return false;
  return eq(sig, hmac(ts + '.' + raw, WEBHOOK_SECRET));
}
function basicAuth(req, id, key) {
  const h = req.headers.authorization || '';
  if (!h.startsWith('Basic ')) return false;
  const [u, p] = Buffer.from(h.slice(6), 'base64').toString().split(':');
  return eq(u, id) && eq(p, key);
}
const hits = new Map();
function rateLimit(req) {
  const ip = req.headers['x-forwarded-for']?.split(',')[0] || req.socket.remoteAddress || '?';
  const n = (hits.get(ip) || 0) + 1;
  hits.set(ip, n);
  if (hits.size > 5000) hits.clear();
  return n <= 120;
}
function saveChatId() {
  try {
    const f = path.join(__dirname, '.env');
    let t = fs.readFileSync(f, 'utf8');
    if (/^TELEGRAM_CHAT_ID=.*$/m.test(t)) t = t.replace(/^TELEGRAM_CHAT_ID=.*$/m, 'TELEGRAM_CHAT_ID=' + TELEGRAM_CHAT_ID);
    else t += '\nTELEGRAM_CHAT_ID=' + TELEGRAM_CHAT_ID + '\n';
    fs.writeFileSync(f, t);
  } catch {}
}
async function resolveChatId() {
  if (!TELEGRAM_TOKEN || TELEGRAM_CHAT_ID) return TELEGRAM_CHAT_ID;
  try {
    const r = await fetch(`https://api.telegram.org/bot${TELEGRAM_TOKEN}/getUpdates`, { signal: AbortSignal.timeout(6000) });
    const d = await r.json();
    const ups = Array.isArray(d.result) ? d.result : [];
    for (let i = ups.length - 1; i >= 0; i--) {
      const u = ups[i];
      const c = u.message?.chat || u.edited_message?.chat || u.callback_query?.message?.chat;
      if (c?.id && c.type === 'private') { TELEGRAM_CHAT_ID = String(c.id); saveChatId(); break; }
    }
  } catch {}
  return TELEGRAM_CHAT_ID;
}
async function tgSend(text, chat) {
  if (!TELEGRAM_TOKEN) return;
  const id = chat || TELEGRAM_CHAT_ID || await resolveChatId();
  if (!id) return;
  fetch(`https://api.telegram.org/bot${TELEGRAM_TOKEN}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: id, text, parse_mode: 'HTML' }),
  }).catch(() => {});
}
async function notify(text) { return tgSend(text); }

/* ---------- Telegram bot: mahsulotlarni boshqarish ---------- */
const TG_CATS = ['Elektronika', 'Kiyim', 'Uy-ro‘zg‘or', 'Oziq-ovqat', 'Go‘zallik', 'Sport', 'Boshqa'];
const tgMode = new Map();
const tgLastProduct = new Map();
let tgOffset = 0, tgBusy = false;
const TG_HELP = `🤖 <b>UzMyShop bot</b>\n\n` +
  `/add — yangi mahsulot qo‘shish\n` +
  `/products — mahsulotlar ro‘yxati\n` +
  `/delete ID — mahsulotni o‘chirish\n` +
  `/img ID — mahsulotga rasm biriktirish\n` +
  `/help — bu yozuv\n\n` +
  `<b>Yangi mahsulot uchun:</b> /add bosilganda quyidagi tartibda yuboring:\n` +
  `Nomi | Narxi | Turkum | Emoji | Tavsif | Eski narxi(ixtiyoriy)\n\n` +
  `Misol:\n` +
  `Choy | 45000 | Oziq-ovqat | 🍵 | 500g paket | 55000\n\n` +
  `Rasm: mahsulot qo‘shgandan keyin yoki /img ID yozib **photo** yuboring — Supabase’ga yuklanadi.`;

function tgNormCat(v) {
  const s = String(v || '').trim().toLowerCase();
  return TG_CATS.find(c => c.toLowerCase() === s) || TG_CATS.find(c => s && c.toLowerCase().includes(s)) || 'Boshqa';
}
async function tgHandle(chat, text) {
  const t = text.trim();
  const low = t.toLowerCase();
  if (/^\/(start|help)/.test(low)) return tgSend(TG_HELP, chat);
  if (/^\/(products|mahsulotlar)/.test(low)) {
    const list = products.slice(-25).map(p => `#${p.id} ${p.em || '🛍️'} ${p.name} — ${p.price} so‘m`).join('\n');
    return tgSend(`📦 <b>Mahsulotlar (${products.length}):</b>\n${list || 'Yo‘q'}\n\nYangi qo‘shish: /add`, chat);
  }
  const del = t.match(/^\/(delete|ochir)\s+(\d+)/i);
  if (del) {
    const id = +del[2];
    const i = products.findIndex(p => String(p.id) === String(id));
    if (i < 0) return tgSend(`❌ #${id} topilmadi`, chat);
    const name = products[i].name;
    products.splice(i, 1); saveProducts();
    return tgSend(`🗑 O‘chirildi: #${id} ${name}`, chat);
  }
  const imgCmd = t.match(/^\/(img|rasm)\s+(\d+)/i);
  if (imgCmd) {
    tgMode.set(chat, 'img'); tgLastProduct.set(chat, +imgCmd[2]);
    return tgSend('Mahsulot rasmini (photo) yuboring', chat);
  }
  if (/^\/(add|mahsulot)/i.test(t)) {
    tgMode.set(chat, 'add');
    return tgSend('Yangi mahsulot ma’lumotlarini yuboring:\n\nNomi | Narxi | Turkum | Emoji | Tavsif | Eski narxi\n\nMisol: Choy | 45000 | Oziq-ovqat | 🍵 | 500g paket | 55000', chat);
  }
  if (tgMode.get(chat) === 'add') {
    const p = t.split(/[\n|]+/).map(x => x.trim()).filter(Boolean);
    const name = p[0] || '';
    const price = Math.round(Number(String(p[1] || '').replace(/[^\d]/g, '')));
    if (!name || !(price > 0)) return tgSend('❌ Nom va narx kerak. Qaytadan yuboring yoki /help', chat);
    const old = Math.round(Number(String(p[5] || '').replace(/[^\d]/g, ''))) || 0;
    const item = {
      id: Date.now(), name: name.slice(0, 120),
      cat: tgNormCat(p[2]), price,
      old: old > price ? old : 0,
      rate: 4.5, sold: 0,
      em: (p[3] || '🛍️').slice(0, 16),
      desc: (p[4] || '').slice(0, 500),
    };
    products.push(item); saveProducts(); tgMode.delete(chat); tgLastProduct.set(chat, item.id);
    await tgSend(`✅ Qo‘shildi: #${item.id} ${item.em} ${item.name} — ${item.price} so‘m\nTurkum: ${item.cat}\n\nEndi rasmini yuboring (photo) yoki keyinroq /img ${item.id}`, chat);
    return notify(`🆕 <b>Yangi mahsulot (bot orqali)</b>\n#${item.id} ${item.em} ${item.name}\n${item.price} so‘m · ${item.cat}`);
  }
  return tgSend(TG_HELP, chat);
}
async function tgPhoto(chat, photo) {
  const id = tgMode.get(chat) === 'img' ? tgLastProduct.get(chat) : tgLastProduct.get(chat);
  if (!id) return tgSend('Avval /add bilan mahsulot qo‘shing yoki /img ID yozing', chat);
  try {
    const fid = photo[photo.length - 1].file_id;
    const f = await fetch(`https://api.telegram.org/bot${TELEGRAM_TOKEN}/getFile?file_id=${fid}`).then(r => r.json());
    if (!f.ok) throw new Error('getFile');
    const bin = await fetch(`https://api.telegram.org/bot${TELEGRAM_TOKEN}/file/bot${TELEGRAM_TOKEN}/${f.result.file_path}`).then(r => r.arrayBuffer());
    const url = await uploadImage(Buffer.from(bin), 'image/jpeg');
    const p = setProductImage(id, url);
    tgMode.delete(chat);
    await tgSend(`🖼 Rasm yuklandi: #${id} ${p?.name || ''}\n${url}`, chat);
  } catch (e) {
    await tgSend(`❌ Rasm yuklanmadi: ${e.message}`, chat);
  }
}
async function tgPoll() {
  if (!TELEGRAM_TOKEN || tgBusy) return;
  tgBusy = true;
  try {
    const u = `https://api.telegram.org/bot${TELEGRAM_TOKEN}/getUpdates?offset=${tgOffset}&timeout=5`;
    const d = await fetch(u, { signal: AbortSignal.timeout(9000) }).then(r => r.json());
    for (const up of (Array.isArray(d.result) ? d.result : [])) {
      tgOffset = up.update_id + 1;
      const m = up.message || up.edited_message;
      if (!m) continue;
      const chat = String(m.chat.id);
      if (TELEGRAM_CHAT_ID && chat !== String(TELEGRAM_CHAT_ID)) continue;
      if (Array.isArray(m.photo) && m.photo.length) { await tgPhoto(chat, m.photo); continue; }
      if (!m.text) continue;
      await tgHandle(chat, m.text);
    }
  } catch {} finally { tgBusy = false; }
}
async function startTelegramBot() {
  if (!TELEGRAM_TOKEN) return;
  if (!TELEGRAM_CHAT_ID) await resolveChatId();
  try {
    const d = await fetch(`https://api.telegram.org/bot${TELEGRAM_TOKEN}/getUpdates?limit=1`, { signal: AbortSignal.timeout(6000) }).then(r => r.json());
    const ups = Array.isArray(d.result) ? d.result : [];
    if (ups.length) tgOffset = ups[ups.length - 1].update_id + 1;
  } catch {}
  setInterval(tgPoll, 2500);
  tgPoll();
}
async function markPaid(orderId, info) {
  const o = orders[orderId];
  if (!o || o.status === 'paid') return o;
  o.status = 'paid';
  o.paidAt = Date.now();
  o.providerTxn = info.txn || '';
  o.provider = info.provider || '';
  persist();
  await notify(`✅ <b>To‘lov tasdiqlandi</b>\nBuyurtma: ${o.id}\nSumma: ${o.amount} so‘m\nPoint: ${o.pointName || 'tanlanmagan'}`);
  return o;
}
function publicOrder(o) {
  return { id: o.id, amount: o.amount, status: o.status, createdAt: o.createdAt, paidAt: o.paidAt || null, smsAt: o.smsAt || null, pointId: o.pointId, pointName: o.pointName };
}
/* SMS ichidagi summani server hisoblagan summa bilan solishtirish.
   Faqat xabar yuborish uchun; Click panelida qo‘lda tekshirish shart. */
function smsAmounts(text) {
  const s = String(text || '').replace(/[a-zA-Z]/g, ' ');
  const out = new Set();
  for (const m of s.match(/\d[\d\s,.\u00a0]*\d|\d/g) || []) {
    const n = Number(m.replace(/[\s,\u00a0]/g, ''));
    if (Number.isFinite(n) && n >= 1000) out.add(Math.round(n));
  }
  return [...out];
}
async function confirmSms(id, token, text) {
  const o = orders[id];
  if (!o || !eq(token, o.token)) return { error: 'Buyurtma topilmadi', status: 404 };
  if (o.status === 'paid' || o.status === 'sms-confirmed') return { ok: true, already: true };
  if (o.expiresAt < Date.now()) return { error: 'Buyurtma muddati tugadi', status: 410 };
  if ((o.smsAttempts || 0) >= 5) return { error: 'Juda ko‘p urinish', status: 429 };
  o.smsAttempts = (o.smsAttempts || 0) + 1;
  const found = smsAmounts(text);
  if (!found.includes(o.amount)) {
    persist();
    return { error: `SMSdagi summa buyurtma summasi (${o.amount} so‘m) bilan mos kelmadi`, status: 400 };
  }
  o.status = 'sms-confirmed';
  o.smsAt = Date.now();
  o.smsText = String(text || '').slice(0, 300);
  persist();
  await notify(`📲 <b>SMS summasi tasdiqlandi</b>\nBuyurtma: ${o.id}\nSumma: ${o.amount} so‘m\nPoint: ${o.pointName || 'tanlanmagan'}\nTel: ${o.phone || '—'}\nSMS: ${escHtml(o.smsText)}\n\n⚠️ Bu faqat SMS bo‘yicha tasdiq — to‘lovni Click panelida qo‘lda tekshiring.`);
  return { ok: true };
}
function escHtml(s) {
  return String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
/* ---------- Supabase Storage: mahsulot rasmlari ---------- */
async function uploadImage(buf, mime = 'image/jpeg') {
  if (!SUPABASE_URL || !SUPABASE_KEY) throw new Error('Supabase sozlanmagan: .env ga SUPABASE_URL va SUPABASE_KEY yozing');
  const ext = ({ 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' })[mime] || 'jpg';
  const name = `${Date.now()}-${crypto.randomBytes(5).toString('hex')}.${ext}`;
  const url = `${SUPABASE_URL}/storage/v1/object/${encodeURIComponent(SUPABASE_BUCKET)}/${name}`;
  const r = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${SUPABASE_KEY}`,
      'Content-Type': mime,
      'Cache-Control': '3600',
      'x-upsert': 'false',
    },
    body: buf,
  });
  if (!r.ok) throw new Error(`Supabase ${r.status}: ${(await r.text()).slice(0, 200)}`);
  return `${SUPABASE_URL}/storage/v1/object/public/${SUPABASE_BUCKET}/${name}`;
}
async function setProductImage(id, url) {
  const p = products.find(x => String(x.id) === String(id));
  if (!p) return null;
  p.img = url; saveProducts();
  return p;
}

/* MacroDroid SMS -> server. Klient summani yubormaydi, faqat SMS matnini. */
async function smsForward(key, text, sender) {
  if (!SMS_FORWARD_KEY || !eq(key, SMS_FORWARD_KEY)) return { error: 'Kalit xato', status: 401 };
  const sms = String(text || '').slice(0, 1000);
  const amounts = smsAmounts(sms);
  if (!amounts.length) return { error: 'SMSda summa topilmadi', status: 400 };
  const now = Date.now();
  const found = Object.values(orders)
    .filter(o => o.status === 'pending' && o.expiresAt >= now && amounts.includes(o.amount))
    .sort((a, b) => b.createdAt - a.createdAt)[0];
  if (!found) {
    await notify(`📩 <b>SMS keldi, mos buyurtma topilmadi</b>\nSummalar: ${amounts.join(', ')}\nSMS: ${escHtml(sms)}`);
    return { ok: false, reason: 'Mos buyurtma yo‘q' };
  }
  const r = await confirmSms(found.id, found.token, sms);
  if (r.error) return r;
  return { ok: true, id: found.id, amount: found.amount };
}
function isAdmin(req) {
  return !!ADMIN_KEY && eq(req.headers['x-admin-key'], ADMIN_KEY);
}

/* ---------- Buyurtma yaratish: summani SERVER hisoblaydi ---------- */
function createOrder(body) {
  const items = Array.isArray(body.items) ? body.items : [];
  if (!items.length || items.length > 50) return null;
  let sum = 0;
  const lines = [];
  for (const it of items) {
    const p = products.find(x => String(x.id) === String(it.id));
    const q = Math.floor(+it.qty);
    if (!p || !(q > 0) || q > 99) return null;
    sum += p.price * q;
    lines.push({ id: p.id, name: p.name, qty: q, price: p.price });
  }
  const point = points.find(p => String(p.id) === String(body.pointId));
  if (!point) return null; // yetkazib berish punktsiz buyurtma yaratilmaydi
  const id = 'ZM' + Date.now().toString(36).toUpperCase() + crypto.randomBytes(3).toString('hex').toUpperCase();
  const order = {
    id, lines, amount: sum, status: 'pending',
    token: crypto.randomBytes(24).toString('hex'),
    phone: String(body.phone || '').slice(0, 30),
    pointId: point.id, pointName: point.name,
    createdAt: Date.now(), expiresAt: Date.now() + 15 * 60 * 1000,
  };
  orders[id] = order;
  persist();
  return order;
}

/* ---------- Payme (JSON-RPC, tiyin bilan ishlaydi) ---------- */
function paymeError(code, msg) {
  return { error: { code, message: { uz: msg, ru: msg, en: msg } } };
}
async function paymeHandle(req, res, raw) {
  if (PAYME_ID && PAYME_KEY && !basicAuth(req, PAYME_ID, PAYME_KEY))
    return send(res, 401, paymeError(-32504, 'Avtorizatsiya xato'));
  const msg = json(raw);
  if (!msg || !msg.method) return send(res, 400, paymeError(-32600, 'Noto‘g‘ri so‘rov'));
  const p = msg.params || {};
  const o = orders[p.account?.order_id];
  const err = (code, m) => send(res, 200, { id: msg.id, ...paymeError(code, m) });
  const ok = result => send(res, 200, { id: msg.id, jsonrpc: '2.0', result });

  if (!o || o.expiresAt < Date.now()) return err(-31001, 'Buyurtma topilmadi yoki muddati tugagan');
  if (+p.amount !== o.amount * 100) return err(-31001, 'Summa mos kelmadi');

  switch (msg.method) {
    case 'CheckPerformTransaction': return ok({ allow: true });
    case 'CreateTransaction':
      if (!p.transaction) return err(-31008, 'Tranzaksiya ko‘rsatilmadi');
      o.paymeTxn = String(p.transaction);
      o.createTime = p.time || Date.now();
      persist();
      return ok({ create_time: o.createTime, transaction: o.paymeTxn, state: 1 });
    case 'PerformTransaction': {
      if (o.paymeTxn && o.paymeTxn !== String(p.transaction)) return err(-31008, 'Tranzaksiya mos kelmadi');
      if (o.status !== 'paid') {
        o.paymeTxn = String(p.transaction);
        await markPaid(o.id, { provider: 'payme', txn: o.paymeTxn });
      }
      return ok({ perform_time: Date.now(), transaction: o.paymeTxn, state: 2 });
    }
    case 'CheckTransaction':
      return ok({
        create_time: o.createTime || 0,
        perform_time: o.paidAt || 0,
        cancel_time: 0,
        transaction: o.paymeTxn || p.transaction || '',
        state: o.status === 'paid' ? 2 : 1,
        reason: 0,
      });
    case 'CancelTransaction':
      if (o.status === 'paid') return err(-31007, 'To‘langan tranzaksiya bekor qilinmaydi');
      o.status = 'cancelled'; persist();
      return ok({ cancel_time: Date.now(), transaction: o.paymeTxn || p.transaction || '', state: -1 });
    default: return err(-32601, 'Noma’lum metod');
  }
}

/* ---------- Click: avval imzoni, keyin provayderdan qayta tekshirish ---------- */
async function clickVerify(body) {
  const oid = body.account?.order_id || body.order_id || body.account?.orderId;
  const o = orders[oid];
  if (!o) return null;
  if (Math.round(+body.amount) !== o.amount) return null;
  // Click API orqali mustaqil tasdiqlash (endpoint/fieldlarni merchant panelidan tekshiring)
  if (CLICK_ID && CLICK_KEY && body.transaction_id) {
    try {
      const auth = Buffer.from(`${CLICK_ID}:${CLICK_KEY}`).toString('base64');
      const r = await fetch(`https://api.click.uz/v2/merchant/transaction/check/${CLICK_ID}/${body.transaction_id}`, {
        headers: { Authorization: auth },
      });
      if (!r.ok) return null;
      const d = await r.json();
      const status = String(d.transaction_status ?? d.status ?? '');
      if (!/^(paid|completed|2)$/i.test(status)) return null;
      if (d.amount != null && Math.round(+d.amount) !== o.amount) return null;
    } catch { return null; }
  }
  return o;
}

/* ---------- Router ---------- */
const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') return send(res, 204, {});
  if (!rateLimit(req)) return send(res, 429, { error: 'Juda ko‘p so‘rov' });

  const u = new URL(req.url, 'http://localhost');
  if (req.method === 'GET' && ['/', '/index.html', '/UzMyShop.html'].includes(u.pathname)) {
    try { return sendHtml(res, fs.readFileSync(HTML_FILE, 'utf8')); }
    catch { return send(res, 500, { error: 'HTML topilmadi' }); }
  }
  /* OSM tile proxy — xarita tashqi domenga bog‘liq bo‘lmaydi */
  if (u.pathname.startsWith('/tiles/') && req.method === 'GET') {
    const m = u.pathname.match(/^\/tiles\/(\d+)\/(\d+)\/(\d+)\.png$/);
    if (!m) return send(res, 404, { error: 'Topilmadi' });
    const z = +m[1], x = +m[2], y = +m[3];
    if (z > 19 || x < 0 || y < 0 || x >= 2 ** z || y >= 2 ** z) return send(res, 400, { error: 'Noto‘g‘ri tile' });
    try {
      const sub = ['a', 'b', 'c'][(x + y + z) % 3];
      const r = await fetch(`https://${sub}.tile.openstreetmap.org/${z}/${x}/${y}.png`, {
        headers: { 'User-Agent': 'UzMyShop/1.0 (map tiles)' },
      });
      if (!r.ok) return send(res, 502, { error: 'Tile olinmadi' });
      const buf = Buffer.from(await r.arrayBuffer());
      res.writeHead(200, {
        'Content-Type': 'image/png',
        'Cache-Control': 'public, max-age=86400',
        'X-Content-Type-Options': 'nosniff',
      });
      return res.end(buf);
    } catch { return send(res, 502, { error: 'Tile olinmadi' }); }
  }

  if (!req.url.startsWith('/api/')) return send(res, 404, { error: 'Topilmadi' });

  const raw = req.method === 'POST' ? await readBody(req, 8 * 1024 * 1024).catch(() => null) : '';
  if (raw === null) return send(res, 400, { error: 'Noto‘g‘ri so‘rov' });
  const body = parseBody(raw, String(req.headers['content-type'] || ''));

  try {
    /* BTS Cargo xaritasi: punktlar + viloyat/tuman ma'lumotlari */
    if (u.pathname === '/api/map' && req.method === 'GET') {
      return send(res, 200, { ...mapMeta, points }, { 'Cache-Control': 'no-store' });
    }
    if (u.pathname === '/api/points' && req.method === 'GET') {
      return send(res, 200, points, { 'Cache-Control': 'no-store' });
    }
    if (u.pathname === '/api/points' && req.method === 'POST') {
      if (!isAdmin(req)) return send(res, 403, { error: 'Admin kaliti xato' });
      const name = String(body.name || '').trim().slice(0, 120);
      const lat = +body.lat, lon = +body.lon;
      if (!name || !isFinite(lat) || !isFinite(lon)) return send(res, 400, { error: 'Nom yoki koordinata xato' });
      const pt = {
        id: String(body.id || 'bts-' + Date.now()), name,
        region: String(body.region || '').slice(0, 40),
        regionLabel: String(body.regionLabel || '').slice(0, 60),
        cityOrDistrict: String(body.cityOrDistrict || '').slice(0, 60),
        address: String(body.address || '').slice(0, 160),
        hours: String(body.hours || '').slice(0, 60),
        phone: String(body.phone || '').slice(0, 30),
        lat, lon,
        hasFittingRoom: !!body.hasFittingRoom,
        maxWeightKg: +body.maxWeightKg || 0,
      };
      if (points.some(p => String(p.id) === pt.id)) return send(res, 409, { error: 'ID band' });
      points.push(pt); savePoints();
      return send(res, 201, pt);
    }
    if (u.pathname.startsWith('/api/points/') && req.method === 'DELETE') {
      if (!isAdmin(req)) return send(res, 403, { error: 'Admin kaliti xato' });
      const id = decodeURIComponent(u.pathname.split('/')[3] || '');
      const i = points.findIndex(p => String(p.id) === id);
      if (i < 0) return send(res, 404, { error: 'Topilmadi' });
      points.splice(i, 1); savePoints();
      return send(res, 200, { ok: true });
    }

    /* Mahsulotlar — yagona manba: server */
    if (u.pathname === '/api/products' && req.method === 'GET') {
      return send(res, 200, products, { 'Cache-Control': 'no-store' });
    }
    if (u.pathname === '/api/products' && req.method === 'POST') {
      if (!isAdmin(req)) return send(res, 403, { error: 'Admin kaliti xato' });
      const name = String(body.name || '').trim().slice(0, 120);
      const price = Math.round(+body.price);
      if (!name || !(price > 0) || price > 1e12) return send(res, 400, { error: 'Nom yoki narx xato' });
      const item = {
        id: +body.id || Date.now(), name,
        cat: String(body.cat || 'Boshqa').slice(0, 40),
        price, old: Math.round(+body.old || 0) > price ? Math.round(+body.old) : 0,
        rate: 4.5, sold: 0,
        em: String(body.em || '🛍️').slice(0, 16),
        img: String(body.img || '').slice(0, 500),
        desc: String(body.desc || '').slice(0, 500),
      };
      if (products.some(p => p.id === item.id)) return send(res, 409, { error: 'ID band' });
      products.push(item); saveProducts();
      return send(res, 201, item);
    }
    if (u.pathname.startsWith('/api/products/') && req.method === 'DELETE') {
      if (!isAdmin(req)) return send(res, 403, { error: 'Admin kaliti xato' });
      const id = +u.pathname.split('/')[3];
      const i = products.findIndex(p => p.id === id);
      if (i < 0) return send(res, 404, { error: 'Topilmadi' });
      products.splice(i, 1); saveProducts();
      return send(res, 200, { ok: true });
    }

    if (u.pathname === '/api/orders' && req.method === 'POST') {
      const o = createOrder(body);
      if (!o) return send(res, 400, { error: 'Mahsulotlar noto‘g‘ri' });
      await notify(`📦 <b>Yangi buyurtma</b>\nID: ${o.id}\nSumma: ${o.amount} so‘m\nPoint: ${o.pointName}\nTel: ${o.phone || '—'}\n${o.lines.map(l => l.name + ' ×' + l.qty).join(', ')}\n\n⏳ Buyurtma qabul qilindi, to‘lov tasdiqlanishi kutilmoqda. Payme/Click webhook kelganda “✅ To‘lov tasdiqlandi” deb yana xabar yuboraman.`);
      return send(res, 201, {
        ...publicOrder(o),
        token: o.token,                    // faqat shu buyurtmani kuzatish uchun
        paymeMerchantId: PAYME_ID || null,
        clickMerchantId: CLICK_MERCHANT_ID || CLICK_ID || null,
        checkoutUrl: clickCheckoutUrl(o, req),
      }, { 'Cache-Control': 'no-store' });
    }
    if (u.pathname.startsWith('/api/orders/') && req.method === 'GET') {
      const o = orders[u.pathname.split('/')[3]];
      if (!o || !eq(u.searchParams.get('token'), o.token)) return send(res, 404, { error: 'Topilmadi' });
      return send(res, 200, publicOrder(o), { 'Cache-Control': 'no-store' });
    }
    if (/^\/api\/orders\/[^/]+\/confirm$/.test(u.pathname) && req.method === 'POST') {
      const id = u.pathname.split('/')[3];
      const r = await confirmSms(id, body.token, `To‘lov ${body.amount || ''} so‘m`);
      if (r.error) return send(res, r.status, { error: r.error });
      return send(res, 200, { ok: true, status: orders[id].status });
    }
    if (/^\/api\/orders\/[^/]+\/sms$/.test(u.pathname) && req.method === 'POST') {
      const id = u.pathname.split('/')[3];
      const r = await confirmSms(id, body.token, body.sms);
      if (r.error) return send(res, r.status, { error: r.error });
      return send(res, 200, { ok: true, status: orders[id].status });
    }
    if (u.pathname === '/api/images' && req.method === 'POST') {
      if (!isAdmin(req)) return send(res, 403, { error: 'Admin kaliti xato' });
      try {
        const data = String(body.data || '').replace(/^data:[^;]+;base64,/, '');
        const url = await uploadImage(Buffer.from(data, 'base64'), String(body.mime || 'image/jpeg'));
        if (body.productId) {
          const p = setProductImage(body.productId, url);
          if (!p) return send(res, 404, { error: 'Mahsulot topilmadi', url });
          return send(res, 200, { url, product: p });
        }
        return send(res, 201, { url });
      } catch (e) { return send(res, 400, { error: e.message }); }
    }
    if (u.pathname === '/api/sms-forward' && req.method === 'POST') {
      const r = await smsForward(body.key, body.sms || body.message, body.sender);
      if (r.error) return send(res, r.status, { error: r.error });
      return send(res, 200, r);
    }
    if (u.pathname === '/api/webhook/payme' && req.method === 'POST') {
      if (!checkWebhook(req, raw)) return send(res, 401, paymeError(-32504, 'Imzo xato'));
      return await paymeHandle(req, res, raw);
    }
    if (u.pathname === '/api/webhook/click' && req.method === 'POST') {
      const action = +body.action;
      const oid = String(body.merchant_trans_id || '');
      const o = orders[oid];
      const common = { click_trans_id: body.click_trans_id || 0, merchant_trans_id: oid };
      if (![0, 1].includes(action)) return send(res, 200, { ...common, error: -3, error_note: 'Action not found' });
      if (!CLICK_SECRET_KEY || !eq(String(body.sign_string || '').toLowerCase(), clickSign(body, action).toLowerCase())) {
        return send(res, 200, { ...common, error: -1, error_note: 'SIGN CHECK FAILED' });
      }
      if (!o) return send(res, 200, { ...common, error: -5, error_note: 'User does not exist' });
      if (Math.round(+body.amount) !== o.amount) return send(res, 200, { ...common, error: -2, error_note: 'Incorrect parameter amount' });

      if (action === 0) {
        if (o.status === 'paid') return send(res, 200, { ...common, error: -4, error_note: 'Already paid' });
        const prepareId = o.clickPrepareId || Date.now();
        o.clickPrepareId = prepareId; persist();
        return send(res, 200, { ...common, merchant_prepare_id: prepareId, error: 0, error_note: 'Success' });
      }

      if (+body.error <= -1) {
        o.status = 'cancelled'; persist();
        return send(res, 200, { ...common, error: -9, error_note: 'Transaction cancelled' });
      }
      if (o.status === 'paid') return send(res, 200, { ...common, merchant_confirm_id: o.clickPrepareId || 1, error: -4, error_note: 'Already paid' });
      await markPaid(o.id, { provider: 'click', txn: String(body.click_trans_id || '') });
      return send(res, 200, { ...common, merchant_confirm_id: o.clickPrepareId || Date.now(), error: 0, error_note: 'Success' });
    }
    return send(res, 404, { error: 'Topilmadi' });
  } catch (e) {
    console.error(e);
    return send(res, 500, { error: 'Server xatoligi' });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`UzMyShop payment API: http://${HOST}:${PORT}`);
  startTelegramBot();
  if (!TELEGRAM_CHAT_ID) {
    const t = setInterval(async () => { if (await resolveChatId()) clearInterval(t); }, 30000);
    t.unref?.();
  }
});
