// מונה "בשבוע האחרון": 7 הימים האחרונים בלי שישי ושבת. שולף מ-Umami (דרך קישור השיתוף, בלי מפתח) כניסות לאתר התבניות
// ושימושים (העתקה, וואטסאפ, צפייה בסרטון, נשימה, טופס 2361, מחשבונים, פתיחת מייל, בקשת סניף חסר), ושומר ל-stats.json.
// באתר מוצג רק מספר המשתמשים (users), לפי בקשת אמיר מ-29.12.2026. האתר קורא את הקובץ מענף stats (כדי לא לגרום לבנייה מחדש של האתר ולרענון אוטומטי אצל הצוות).
const fs = require('fs');
const BASE = 'https://cloud.umami.is/analytics/eu/api';
const SHARE_ID = 'q4hxx6QNVmyeoB8g';
const OUT = process.argv[2] || 'stats.json';

const isCopy = name =>
  /^העתקה:/.test(name) ||
  (/^וואטסאפ:/.test(name) && !/הצטרפות|כבר בקבוצה/.test(name)) ||
  /^סרטון [^:]+: התחילו לצפות$/.test(name) ||
  name === 'סרטון: איך זה נוצר' ||
  name === 'נשימה: התחלה' ||
  name === 'טופס 2361: פתיחה' ||
  /^כלי: (מחשבון|חישוב)/.test(name) ||
  /^חישוב:/.test(name) ||
  name === 'קישור למייל: פתיחת מייל' ||
  name === 'בקשת סניף חסר';

(async () => {
  const sh = await (await fetch(`${BASE}/share/${SHARE_ID}`)).json();
  if (!sh.token || !sh.websiteId) throw new Error('share: ' + JSON.stringify(sh).slice(0, 200));
  const headers = { 'x-umami-share-token': sh.token, 'x-umami-share-context': '1', accept: 'application/json' };
  // 7 הימים האחרונים לפי לוח השנה בישראל (כולל היום), בלי שישי ושבת
  const ilParts = ms => Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', weekday: 'short', hourCycle: 'h23' }).formatToParts(new Date(ms)).map(x => [x.type, x.value]));
  const ilMidnight = ms => { const p = ilParts(ms); const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second); return Date.UTC(+p.year, +p.month - 1, +p.day) - (asUtc - Math.floor(ms / 1000) * 1000); };
  const now = Date.now();
  const days = [];
  for (let i = 0; i < 7; i++) {
    const s0 = ilMidnight(ilMidnight(now) - i * 864e5 + 12 * 36e5); // חצות של היום ה-i אחורה (עמיד לשעון קיץ)
    const wd = ilParts(s0 + 12 * 36e5).weekday;
    if (wd === 'Fri' || wd === 'Sat') continue;
    const e0 = i === 0 ? now : ilMidnight(s0 + 36 * 36e5) - 1;
    days.push([s0, e0]);
  }
  const get = async (path, a, b) => {
    const r = await fetch(`${BASE}/websites/${sh.websiteId}/${path}&startAt=${a}&endAt=${b}`, { headers });
    const t = await r.text();
    if (!r.ok) throw new Error(`${path} -> ${r.status} ${t.slice(0, 200)}`);
    return JSON.parse(t);
  };
  const v = x => (x && typeof x === 'object') ? Number(x.value) : Number(x);
  let visits = 0, copies = 0;
  for (const [a, b] of days) {
    const st = await get('stats?path=c.%2FShikum-msg', a, b);
    const ev = await get('metrics?type=event&limit=2000', a, b);
    visits += v(st.pageviews); // "כניסות" = צפיות בדפים (views), לפי בקשת אמיר
    copies += ev.filter(e => isCopy(e.x)).reduce((s, e) => s + Number(e.y), 0);
  }
  // "משתמשים" = מכשירים שונים ב-7 הימים האחרונים. שליפה אחת על כל הטווח (כולל שישי ושבת), כדי שמי שנכנס בכמה ימים ייספר פעם אחת
  const wk = await get('stats?path=c.%2FShikum-msg', ilMidnight(ilMidnight(now) - 6 * 864e5 + 12 * 36e5), now);
  const users = v(wk.visitors);
  if (!(users > 0)) throw new Error('bad users: ' + JSON.stringify(wk).slice(0, 200));
  if (!Number.isFinite(visits) || !Number.isFinite(copies)) throw new Error('bad numbers');
  fs.writeFileSync(OUT, JSON.stringify({ users, visits, copies, workdays: days.length, updated: new Date().toISOString() }, null, 1) + '\n');
  console.log({ users, visits, copies });
})().catch(e => { console.error(e.message); process.exitCode = 1; });
