# MacroDroid: SMS ni avtomatik serverga yuborish

Telefonga MacroDroid oâ€˜rnatib, yangi makros yaratang.

## 1) Trigger

**SMS Received**
- Select: **Any Number** (yoki Click SMS raqamini tanlang)
- Content: **Any Content** (sinov uchun). Keyinchalik `Contains (Regex)` qilib `\d[\d\s,]*\s*(so.?m|sum)` qoâ€˜yishingiz mumkin.
- MacroDroidga **RECEIVE_SMS** ruxsatini bering.

> Eslatma: makro **SMS kelgan telefon**da ishlashi kerak. Agar SMS mijozga kelsa, makro mijoz telefonida boâ€˜lishi lozim. Sizning (sotuvchi) telefoningizga Click xabari kelsa â€” makro siznikida ishlaydi.

## 2) Action: HTTP Request

- Method: **POST**
- URL: `https://<YOUR_DOMAIN>/api/sms-forward`
  lokal sinov uchun: `http://<PC_LAN_IP>:3000/api/sms-forward` (telefon va kompyuter bir Wi-Fida boâ€˜lishi kerak)
- Content type: **application/x-www-form-urlencoded**
- Body (bir qator):

```
key=__SMS_KEY__&sms={sms_message}&sender={sms_number}
```

Agar **application/json** tanlasangiz:

```
{"key":"__SMS_KEY__","sms":"{sms_message}","sender":"{sms_number}"}
```

## 3) Ixtiyoriy: natijani koâ€˜rish

HTTP Request javobini oâ€˜zgaruvchiga saqlang, keyin **Display Notification** qoâ€˜shib natijani koâ€˜rsating.

## 4) Sinov

Telefondan SMS yuborib makroni ishga tushiring. Server javobi:

- `{"ok":false,"reason":"Mos buyurtma yoâ€˜q"}` â€” SMS qabul qilindi, lekin bu summa boâ€˜yicha kutayotgan buyurtma yoâ€˜q.
- `{"ok":true,"id":"...","amount":...}` â€” mos buyurtma topildi, Telegramga `ðŸ“² SMS summasi tasdiqlandi` yuborildi.
- `{"error":"Kalit xato"}` â€” `key` notoâ€˜gâ€˜ri.

## Xavfsizlik

`key` faqat `.env` va shu faylda. Uni sayt/APK kodiga yozmang. Telegram tokeni yashirin qoladi.

