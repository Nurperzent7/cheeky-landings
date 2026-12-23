// Уведомление в Telegram, если на лендинге пропала кнопка Apple Pay.
//
// Подключение в обработчике POST /api/e, после разбора тела запроса:
//   import { alertPayment } from "./telegram-alert.mjs";
//   await alertPayment(body.e, request.headers.get("referer"));   // в Express: req.get("referer")
//
// Переменные окружения на сервере (в код и в чат не вставлять):
//   TELEGRAM_BOT_TOKEN  токен бота от @BotFather
//   TELEGRAM_CHAT_ID    chat_id получателя; несколько через запятую
//
// Проверка: TELEGRAM_BOT_TOKEN=... TELEGRAM_CHAT_ID=... node telegram-alert.mjs --test

import { pathToFileURL } from "node:url";

const TEXT = {
  applepay_missing: "На iPhone не появилась кнопка Apple Pay",
  wallet_error: "Не загрузились кнопки быстрой оплаты (Apple Pay, Google Pay, Link)",
};
const PAGES = ["glutes", "glutes3", "method", "method27", "miami"];
const PAUSE_MS = 60 * 60 * 1000; // одинаковые уведомления не чаще раза в час
const lastSent = new Map();      // память одного процесса: при нескольких экземплярах сервера возможны повторы

function pageName(referer) {
  try {
    const name = new URL(referer).pathname.split("/").filter(Boolean)[0];
    return PAGES.includes(name) ? name : "другая страница";
  } catch { return "страница неизвестна"; }
}

async function send(text) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chats = (process.env.TELEGRAM_CHAT_ID || "").split(",").map(s => s.trim()).filter(Boolean);
  if (!token || !chats.length) { console.error("[telegram] не заданы TELEGRAM_BOT_TOKEN или TELEGRAM_CHAT_ID"); return false; }
  const results = await Promise.all(chats.map(async chat_id => {
    try {
      const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ chat_id, text }),
        signal: AbortSignal.timeout(3000),
      });
      if (!r.ok) console.error("[telegram] не отправлено, код", r.status);
      return r.ok;
    } catch (err) { console.error("[telegram] не отправлено:", err.name); return false; }
  }));
  return results.some(Boolean);
}

// Никогда не бросает ошибку: сбой Telegram не должен влиять на сайт.
export async function alertPayment(event, referer) {
  if (typeof event !== "string" || !Object.hasOwn(TEXT, event)) return false;
  const page = pageName(referer), key = event + ":" + page, now = Date.now(), prev = lastSent.get(key);
  if (prev !== undefined && now - prev < PAUSE_MS) return false;
  lastSent.set(key, now);
  const time = new Date(now).toLocaleString("ru-RU", { timeZone: "Asia/Almaty", dateStyle: "short", timeStyle: "short" });
  const ok = await send(`⚠️ ${TEXT[event]}\nСтраница: ${page}\nВремя: ${time} (Алматы)\nПроверьте лендинг на iPhone в Safari.`);
  if (!ok) lastSent.delete(key);
  return ok;
}

if (process.argv.includes("--test") && process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(await send("Тест: уведомления об Apple Pay на cheekyform.com настроены.") ? "Отправлено" : "Не отправлено");
}
