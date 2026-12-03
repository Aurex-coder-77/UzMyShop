# UzMyShop — loyiha fayllari

Bu yerda ilova va serverning **faqat kod/qator qismi** bor. Maxfiy kalitlar qasddan kiritilmagan.

## Ichida nima bor

| Fayl | Nima |
|---|---|
| `uzmyshop-payment/server.js` | API, buyurtma, to‘lov, Telegram bot, xarita, tile proxy, Supabase yuklash |
| `uzmyshop-payment/index.html` | Server xizmat qiladigan sayt |
| `uzmyshop-payment/products.json` | 22 mahsulot |
| `uzmyshop-payment/points.json` | 99 BTS punkti |
| `uzmyshop-payment/mapMeta.json` | 14 viloyat, 201 tuman |
| `uzmyshop-payment/.env.example` | To‘ldirish kerak bo‘lgan o‘zgaruvchilar shabloni |
| `uzmyshop-payment/README.md` | Umumiy izoh |
| `uzmyshop-payment/DEPLOY.md` | VPS/Railway + Supabase + Telegram bot sozlamalari |
| `uzmyshop-payment/data/orders.json` | Bo‘sh buyurtma bazasi |
| `UzMyShop.html` | Asosiy HTML manbasi (tahrir uchun) |
| `UzMyShop-APK.zip` | AppMint’ga yuklash uchun tayyor ZIP |
| `MACRODROID_SETUP.md` | SMS yuborish makrosi (kalit o‘rniga `__SMS_KEY__`) |

## YO‘Q narsalar (qasddan)

- `.env` — unda Telegram tokeni, chat ID, `SMS_FORWARD_KEY` bor edi. Do‘stim o‘zi `.env.example` dan nusxa olib, o‘z qiymatlarini yozsin.
- Supabase `service_role` kaliti.
- Payme / Click merchant kalitlari.
- `cloudflared` va uning loglari.

## Do‘stim nima qiladi

1. `uzmyshop-payment` papkasini ochadi.
2. `.env.example` ni `.env` ga ko‘chirib, o‘z qiymatlarini yozadi:
   `TELEGRAM_TOKEN`, `TELEGRAM_CHAT_ID`, `SUPABASE_URL`, `SUPABASE_KEY`, `SMS_FORWARD_KEY`, keyincha `PAYME_*` / `CLICK_*`.
3. Kompyuterda sinov: `node server.js` → `http://localhost:3000/`.
4. Doimiy uchun `DEPLOY.md` bo‘yicha VPS/Railway’ga joylashtiradi.
5. Supabase’da `product-images` nomli **public bucket** yaratib, URL va `service_role` kalitini `.env` ga yozadi.
6. Bot orqali mahsulot qo‘shish: `/add`, keyin `Nomi | Narxi | Turkum | Emoji | Tavsif`, so‘ng **photo**.

## Eslatma

`UzMyShop-APK.zip` ichidagi `APK_API` hozircha vaqtinchalik Cloudflare tunnel manziliga qarashli. Doimiy domenga o‘tgach, `index.html` dagi `APK_API` ni yangilash kerak.
