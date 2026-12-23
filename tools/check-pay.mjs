// Проверка перед публикацией: не задела ли правка дизайна оплату.
// Запуск из папки с лендингами:  node tools/check-pay.mjs
import {readFileSync, readdirSync, existsSync} from "node:fs";
import {createHash} from "node:crypto";
import {join, dirname} from "node:path";
import {fileURLToPath} from "node:url";

const root = process.argv[2] || join(dirname(fileURLToPath(import.meta.url)), "..");
const PAY_FILE = "lp/cheeky-pay.v1.js";
const PAY_HASH = "b6dca60773208cb5";
const STUB = {"#0f8a65":"fc45a96b5114403d", "#24567a":"9f58102cf9220989"};
const PAGES = ["glutes","glutes3","method","method27","miami"];
const IDS = ["orderModal","c3Pay","c3PayBox","c3Express","c3Or","c3Card","c3PayBtn","omPayErr","omEmail","omConsent"];
const sha = s=>createHash("sha256").update(s.replace(/\r\n/g,"\n")).digest("hex").slice(0,16);
let bad = 0;
const fail = (where, msg)=>{ bad++; console.log(`ОШИБКА  ${where}: ${msg}`); };

if(!existsSync(join(root,PAY_FILE))) fail(PAY_FILE, "файла нет, оплата не заработает ни на одной странице");
else if(sha(readFileSync(join(root,PAY_FILE),"utf8")) !== PAY_HASH) fail(PAY_FILE, "файл оплаты изменён");

const extra = readdirSync(root,{withFileTypes:true}).filter(d=>d.isDirectory() && !PAGES.includes(d.name) && existsSync(join(root,d.name,"index.html"))).map(d=>d.name);
for(const page of [...PAGES, ...extra]){
  const f = join(root,page,"index.html"), before = bad;
  if(!existsSync(f)){ fail(page,"нет index.html"); continue; }
  const raw = readFileSync(f,"utf8"), html = raw.replace(/<!--[\s\S]*?-->/g,"");
  if(extra.includes(page) && !html.includes("orderModal")) continue;
  for(const id of IDS){
    const n = html.split(`id="${id}"`).length-1;
    if(n!==1) fail(page, n ? `элемент #${id} повторяется ${n} раза` : `удалён элемент #${id}`);
  }
  const m = html.match(/\/\* PAY-START[\s\S]*?PAY-END \*\//);
  if(!m) fail(page,"удалён блок PAY-START … PAY-END");
  else{ const accent = (m[0].match(/accent:"([^"]+)"/)||[])[1]; if(STUB[accent] !== sha(m[0])) fail(page,"изменён блок PAY-START … PAY-END"); }
  if(html.includes("expressCheckout") || html.includes("js.stripe.com")) fail(page,"в страницу вернулся старый код Stripe");
  const hide = [...html.matchAll(/([^{}]*(?:c3-express|c3Express|c3-paybox|c3PayBox)[^{}]*)\{([^}]*)\}/g)].filter(x=>/display\s*:\s*none|visibility\s*:\s*hidden|opacity\s*:\s*0(?![.\d])/.test(x[2]) && x[1].split(",").some(s=>/c3-express|c3Express|c3-paybox|c3PayBox/.test(s) && !/:empty|c3-nowallet|c3-redirect/.test(s)));
  if(hide.length) fail(page,"стили скрывают кнопки оплаты: "+hide[0][1].trim().slice(-80));
  if(bad===before) console.log(`ок      ${page}`);
}
console.log(bad ? `\nНе публикуйте: ошибок ${bad}.` : "\nОплата не задета, можно публиковать. После публикации проверьте Apple Pay на iPhone.");
process.exit(bad ? 1 : 0);
