# UzMyShop — xavfsiz to‘lov tasdiqlash

Bu server **Payme / Click** to‘lovlarini faqat server tomonda tasdiqlaydi. APK/SMS ga ishonilmaydi.

## Nega shunday?

- SMS soxtalashtirilishi mumkin, `RECEIVE_SMS` ruxsati Google Playda cheklangan.
- Summani mijoz yuborsa, uni o‘zgartirib bo‘ladi → **summani server hisoblaydi** (`products.json`).
- Maxfiy kalitlar hech qachon APK ichiga kirmaydi.
- Payme/Click webhook faqat `https` orqali keladi va tasdiqlangandan keyingina buyurtma `paid` bo‘ladi.

## BTS Cargo punktlari va buyurtma haqida bilish

- Punktlar **serverdagi `points.json`** da saqlanadi (yagona manba). Ular `Uzxarita-main` loyihasidagi haqiqiy 99 ta BTS punktidan olingan: nom, viloyat/tuman, manzil, ish vaqti, telefon, koordinata, probka va og‘irlik cheklovi.
- Viloyatlar va 201 ta tuman ma’lumoti `mapMeta.json` da; ular xaritada filtr va qatlam sifatida ishlatiladi.
- Ilova `GET /api/map` orqali **punktlar + viloyatlar + tumanlar** ni bir so‘rovda yuklaydi. Xaritada qidiruv, viloyat filtri, tuman qatlami, klasterlar va “Yaqinim” (geolokatsiya) mavjud.
- `Uzxarita-main` React loyihasining o‘zi ilovaga qo‘shilmaydi — faqat uning ma’lumotlari JSON ga o‘g‘irilgan. Shuning uchun HTML/APK hajmi kattalashmaydi.
- Xarita plitkalari `GET /tiles/{z}/{x}/{y}.png` orqali **shu serverdan** olinadi (OSM ga proxy). Brauzer tashqi `tile.openstreetmap.org` domeniga murojaat qilmaydi, “Access blocked” muammosi yo‘qoladi.
- Buyurtma yaratilganda va to‘lov tasdiqlanganda server **Telegram bot** orqali sizga xabar yuboradi: buyurtma ID si, summa, tanlangan punkt, telefon va mahsulotlar.
- Shuning uchun “odam zakaz bersa qanday bilamiz?” degan savolga javob: **Telegram xabar + serverdagi `data/orders.json` + ilovaning admin paneli**. Uchala joyda bir xil ma’lumot.

Sozlash:
1. Telegram’da @BotFather’ga `/newbot` yozib bot oching, tokenni oling.
2. Tokenni `.env` dagi `TELEGRAM_TOKEN` ga yozing.
3. Botga o‘z akkauntingizdan `/start` yuboring — **chat ID ni server o‘zi topib oladi** va `.env` ga yozib qo‘yadi. `getUpdates` bilan qo‘lda olish shart emas.
4. Serverni qayta ishga tushiring (yoki birinchi buyurtma kutilganda o‘zi qayta urinadi).

> Railway kabi bulut platformalarida `.env` yozilmaydi (faqat o‘qiladi), shuning uchun u yerda `TELEGRAM_CHAT_ID` ni Variables bo‘limiga qo‘lda kiriting yoki lokal `.env` dan olib qo‘ying.

## Eng oson usul (VPS / Nginx kerak emas)

### A) Railway — doimiy ishlatish uchun tavsiya etiladi
```bash
npm install -g @railway/cli
railway login
cd uzmyshop-payment
railway init
railway up
railway domain
```
Keyin olingan `https://...railway.app` manzilini:
- Payme/Click panelidagi **callback URL** qilib kiriting;
- ilovadagi **To‘lov serveri manzili** qilib saqlang.

Kalitlarni Railway veb-sahifasida **Variables** bo‘limiga yozing (`PAYME_ID`, `PAYME_KEY`, `CLICK_ID`, `CLICK_KEY`, `WEBHOOK_SECRET`, `ADMIN_KEY`, `PUBLIC_ORIGIN`). `.env` fayli yuklanmaydi — kalitlarni shufa yozing.

### B) Cloudflare Tunnel — 5 daqiqada sinov uchun
```bash
node server.js
# ikkinchi terminalda:
cloudflared tunnel --url http://localhost:3000
```
Chiqqan `https://xxxx.trycloudflare.com` manzilini Payme/Click va ilovaga kiriting. **Kamchiligi:** tunnel to‘xtaganda manzil o‘zgaradi — shuning uchun doimiy ish uchun Railway yaxshi.

## Ishga tushirish (o‘z VPS’ingiz bo‘lsa)

```bash
cd uzmyshop-payment
cp .env.example .env      # kalitlaringizni yozing
node server.js            # yoki: pm2 start server.js
```

Port `127.0.0.1:3000` da ochiladi. Tashqariga **Nginx/Caddy orqali HTTPS** bilan chiqaring:

```nginx
server {
  listen 443 ssl http2;
  server_name api.example.uz;
  ssl_certificate     /etc/letsencrypt/live/api.example.uz/fullchain.pem;
  ssl_certificate_key /etc/letsencrypt/live/api.example.uz/privkey.pem;

  location /api/ {
    proxy_pass http://127.0.0.1:3000;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto https;
  }
}
```

## Provayder sozlamalari

Payme merchant panelida **callback URL**:
```
https://api.example.uz/api/webhook/payme
```
Click merchant panelida **Prepare/Complete URL**:
```
https://api.example.uz/api/webhook/click
```

Click avtomatik ochilishi uchun `.env` ga:
```
CLICK_SERVICE_ID=...
CLICK_MERCHANT_ID=...
CLICK_MERCHANT_USER_ID=...   # ixtiyoriy
CLICK_SECRET_KEY=...         # Prepare/Complete imzosini tekshirish uchun
APP_ORIGIN=https://shop.example.uz
```
To‘lash bosilganda server buyurtmani yaratadi va mijozni oldindan to‘ldirilgan Click sahifasiga yo‘naltiradi:
`service_id`, `merchant_id`, `amount` (server hisoblagan), `transaction_param` = buyurtma ID, `return_url` = ilova.

Click **Prepare (`action=0`)** va **Complete (`action=1`)** so‘rovlarining MD5 imzosi `CLICK_SECRET_KEY` bilan tekshiriladi, summa yana buyurtma summasi bilan solishtiriladi. Faqat shundan keyin buyurtma `paid` bo‘ladi va Telegramga **“✅ To‘lov tasdiqlandi”** xabari ketadi. **SMS ga ishonilmaydi** — bu xavfsiz emas; xuddi shuni server tomonidan imzolangan webhook qiladi.

`PAYME_ID / PAYME_KEY` ni `.env` ga yozing. `WEBHOOK_SECRET` faqat Payme/HMAC uchun ishlatiladi.

### Click API bo‘lmaganda: SMS bo‘yicha tasdiqlash
Agar merchant API olish imkoni bo‘lmasa, ilova mijozdan Click SMS matnini oladi va `POST /api/orders/:id/sms` ga yuboradi. Server SMS ichidagi summalarni ajratib, **o‘zi hisoblagan buyurtma summasi** bilan solishtiradi. Mos kelsa Telegramga `📲 SMS summasi tasdiqlandi` xabari ketadi (buyurtma ID, summa, punkt, tel, SMS matni bilan).

Bu faqat **xabarnoma** mexanizmi: SMSni hamma yozishi mumkin, shuning uchun to‘lovni yana **Click shaxsiy kabinetida qo‘lda tekshirish shart**. 5 marta noto‘g‘ri urinishdan keyin buyurtma bloklanadi.

“Online to‘lash” bosilganda ilova **Click sahifasini yangi oynada ochadi** va buyurtma yaratadi. Mijoz to‘lovdan keyin summani ilovaga kiritib **“Tasdiqlash”** bosadi → `POST /api/orders/:id/confirm` → server summani o‘zi hisoblagan summa bilan solishtiradi va Telegramga xabar yuboradi. SMS katakchasi olib tashlangan.

Avtomatik yuborish uchun **MacroDroid** ham ishlatish mumkin: `POST /api/sms-forward` ga `key` + `{sms_message}` yuboriladi. Server summani SMSdan olib, kutayotgan buyurtma bilan solishtiradi. To‘liq makro sozlamalari: `MACRODROID_SETUP.md`.

> **Diqqat:** `paymeHandle()` dagi xato kodlari umumiy sxema bo‘yicha yozilgan. Ishga tushirishdan oldin uni o‘zingizning merchant panelingiz dokumentatsiyasi bilan solishtirib chiqing. Click tomoni rasmiy Shop API (Prepare/Complete) sxemasiga o‘tkazildi.

## Telegram bot buyruqlari

Faqat `TELEGRAM_CHAT_ID` admin yuborgan xabarlar qabul qilinadi:

- `/add` → keyin `Nomi | Narxi | Turkum | Emoji | Tavsif | Eski narxi` formatida mahsulot yuboring
- `/products` → oxirgi 25 mahsulot
- `/delete ID` → mahsulotni o‘chirish
- `/help` → yordam

Qo‘shilgan mahsulot darhol `products.json` ga yoziladi va ilovada ko‘rinadi. Telefon/APK uchun og‘ir SVG sindirish o‘rniga oddiy blur ishlatiladi (`@media max-width:820px`).

VPS/Railway uchun: `DEPLOY.md`.

## Endpointlar

| Endpoint | Nima qiladi |
|---|---|
| `GET /` | Ilovaning o‘zi (`index.html`). Shu manzildan ochilsa `PAY_API` avtomatik `location.origin` ga o‘rnatiladi |
| `GET /tiles/{z}/{x}/{y}.png` | OSM xarita plitkalari (server orqali proxy) |
| `POST /api/orders` | `{items:[{id,qty}], phone, pointId}` → server summani hisoblab `orderId + token` qaytaradi (`pointId` majburiy) |
| `GET /api/orders/:id?token=...` | APK statusni so‘raydi (`pending` / `paid`) |
| `POST /api/webhook/payme` | Payme JSON-RPC: `CheckPerformTransaction`, `CreateTransaction`, `PerformTransaction`, `CheckTransaction`, `CancelTransaction` |
| `POST /api/webhook/click` | Click webhook → qo‘shimcha ravishda Click API orqali qayta tekshiradi |
| `GET /api/map` | Xarita ma’lumotlari: punktlar + viloyatlar + tumanlar |
| `GET /api/points` | Faqat BTS Cargo punktlari |
| `POST /api/points` | Yangi punkt (`x-admin-key` bilan, string `id` bilan) |
| `DELETE /api/points/:id` | Punktni o‘chirish (string `id`, URL encode qilinadi) |
| `GET /api/products` | Mahsulotlar ro‘yxati (APK shu ro‘yxatni yuklaydi) |
| `POST /api/products` | Yangi mahsulot (`x-admin-key` header bilan) |
| `DELETE /api/products/:id` | Mahsulot o‘chirish (`x-admin-key` bilan) |

## Mahsulot qo‘shish (muammo bo‘lmasligi uchun)

**Yagona manba — `products.json` (server).** APK ochilganda `GET /api/products` bilan ro‘yxatni yuklaydi va ichidagi eski ro‘yxatni almashtiradi. Admin panelidan qo‘shilgan mahsulot ham avtomatik serverga yoziladi. Shuning uchun narx ikki joyda farq qilmaydi va to‘lov summasi har doim to‘g‘ri keladi.

Admin panelga kirish uchun profilda **“Admin kaliti”** maydoniga `.env` dagi `ADMIN_KEY` ni kiriting. Kalit faqat sizda — APK ichiga yozilmaydi, `localStorage` da saqlanadi. Server o‘chirib qo‘yilsa, APK ichidagi zaxira ro‘yxat ishlayveradi (offline rejim).

## Xavfsizlik choralari

- HTTPS (Nginx/Caddy), `no-store`, `nosniff`, `no-referrer`
- IP bo‘yicha rate-limit (120 so‘rov/min)
- `crypto.timingSafeEqual` bilan maxfiy kalit/token solishtirish
- webhook uchun `timestamp + HMAC` (5 daqiqalik oyna) → replay himoyasi
- `markPaid()` idempotent — ikki marta kelgan webhook zarar qilmaydi
- 15 daqiqadan keyin buyurtma muddati tugaydi
- Ma’lumotlar `data/orders.json` ga atomic yoziladi (keyin SQLite/Postgresga almashtiring)

## Keyingi qadam

1. `.env` ni to‘ldiring, Nginx bilan HTTPS oching.
2. Payme/Click panelida callback URL larni kiriting.
3. HTML dagi `PAY_API` manzilini shu serverga qarating (profil sahifasida sozlanadi).
4. APK da `hardwareAccelerated=true` va `INTERNET` ruxsati bo‘lsin.
