# VPS / Railway ga joylashtirish

Bu server saytni, xaritani, mahsulotlarni, buyurtmalarni va Telegram botni ishga tushiradi.
**Uzxarita React ilovasini joylashtirish shart emas** — faqat undan olingan `points.json` va `mapMeta.json` yetarli.

## 1) VPS ga ko‘chirish

```bash
sudo apt update && sudo apt install -y nodejs nginx
mkdir -p /var/www/uzmyshop
# uzmyshop-payment papkasidagi hamma faylni shu yerga yuklang:
# server.js, index.html, products.json, points.json, mapMeta.json,
# .env, data/, assets/ (agar bor bo'lsa)
cd /var/www/uzmyshop
node -v   # 18+
```

`.env` ichida:
```
PORT=3000
HOST=127.0.0.1
PUBLIC_ORIGIN=https://shop.example.uz
APP_ORIGIN=https://shop.example.uz
TELEGRAM_TOKEN=...
TELEGRAM_CHAT_ID=...
SMS_FORWARD_KEY=...
ADMIN_KEY=...
```

> Nginx ishlatayotganda `HOST=127.0.0.1` qiling.

## 2) systemd xizmati

`/etc/systemd/system/uzmyshop.service`:

```ini
[Unit]
Description=UzMyShop API
After=network.target

[Service]
Type=simple
WorkingDirectory=/var/www/uzmyshop
ExecStart=/usr/bin/node server.js
Restart=always
User=www-data

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now uzmyshop
sudo systemctl status uzmyshop
```

## 3) Nginx + SSL

```nginx
server {
    listen 80;
    server_name shop.example.uz;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }
}
```

```bash
sudo certbot --nginx -d shop.example.uz
sudo systemctl reload nginx
```

## 4) Xarita

Server xaritani o‘zi xizmat qiladi:

| Endpoint | Ma’lumot |
|---|---|
| `GET /api/map` | 99 punkt, 201 tuman, 14 viloyat |
| `GET /api/points` | punktlar ro‘yxati |
| `GET /tiles/{z}/{x}/{y}.png` | OSM tile’lari (server proxy) |

APK ichidagi HTML yangi domenga o‘tganda `PAY_API` ni yangilang:
`index.html` dagi `APK_API='https://shop.example.uz'` yoki ilova profilidagi “To‘lov serveri manzili”.

## 5) Telegram bot orqali mahsulot qo‘shish

Botga yuborish kerak:

```
/add
```

Keyin:

```
Choy | 45000 | Oziq-ovqat | 🍵 | 500g paket | 55000
```

Bu yerda: `Nomi | Narxi | Turkum | Emoji | Tavsif | Eski narxi (ixtiyoriy)`.

Boshqa buyruqlar:

```
/products       — oxirgi 25 mahsulot
/delete ID      — mahsulotni o‘chirish
/help           — yordam
```

Faqat `TELEGRAM_CHAT_ID` dagi admin xabarlari qabul qilinadi. Qo‘shilgan mahsulot darhol `products.json` ga yoziladi va ilovada ko‘rinadi.

## 6) Supabase Storage — mahsulot rasmlari

1. Supabase’da yangi project oching.
2. **Storage → New bucket**: nomi `product-images`, **Public bucket** belgilang.
3. **Project Settings → API** dan `Project URL` va `service_role` kalitini oling.
4. `.env` ga yozing (hech qaerda boshga yozmang):
```
SUPABASE_URL=https://xxxx.supabase.co
SUPABASE_KEY=<service_role key>
SUPABASE_BUCKET=product-images
```
`service_role` RLS’ni chetlab o‘tadi. Agar faqat `anon` kalit ishlatsangiz, bucket public bo‘lishi va `storage.objects` uchun `insert` policy bo‘lishi kerak.

**Telegram orqali rasm yuklash:**
```
/add
Choy | 45000 | Oziq-ovqat | 🍵 | 500g paket
```
so‘ng **photo** yuboring — rasm Supabase’ga yuklanib, mahsulotga biriktiriladi va ilovada ko‘rinadi.

Boshqa mahsulotga rasm qo‘yish uchun: `/img ID` → photo.

API orqali (admin kaliti bilan): `POST /api/images` → `{data: "base64...", mime: "image/jpeg", productId: 123}`.

## Railway

```bash
railway login
railway init
railway up
railway domain
```

Railway’da Variables bo‘limida `TELEGRAM_CHAT_ID` ni qo‘lda kiriting. `HOST=0.0.0.0` bo‘lsin.
