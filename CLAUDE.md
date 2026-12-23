# Правила для правок лендингов Cheeky Form

Лендинги: `glutes`, `glutes3`, `method`, `method27`, `miami` (в каждом `index.html`).
Код оплаты Stripe (Apple Pay, Google Pay, Link, карта) лежит отдельно: `lp/cheeky-pay.v1.js`.

При правках текста, картинок, цен и дизайна:
1. Не менять `lp/cheeky-pay.v1.js`.
2. Не менять и не удалять в страницах блок `PAY-START … PAY-END`.
3. Не удалять, не переименовывать и не скрывать элементы `#orderModal`, `#c3Pay`, `#c3PayBox`, `#c3Express`, `#c3Or`, `#c3Card`, `#c3PayBtn`, `#omPayErr`, `#omEmail`, `#omConsent`.
4. Не вставлять код Stripe прямо в страницу.
5. Менять только нужное место, не переписывать страницу целиком.
6. Перед публикацией запустить `node tools/check-pay.mjs`. Если есть ошибка, не публиковать.

Менять саму оплату можно только по прямой просьбе. Тогда создать `cheeky-pay.v2.js`, обновить путь в страницах и контрольные суммы в `tools/check-pay.mjs`, проверить Apple Pay на iPhone.
Заголовки сервера `Content-Security-Policy` и `Permissions-Policy` должны и дальше разрешать `js.stripe.com` и `payment`.
