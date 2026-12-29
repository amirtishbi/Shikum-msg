// מונה "בשבוע האחרון": 7 הימים האחרונים בלי שישי ושבת. שולף מ-Umami (דרך קישור השיתוף, בלי מפתח) כניסות לאתר התבניות
// ושימושים (העתקה, וואטסאפ, צפייה בסרטון, נשימה, טופס 2361, מחשבונים, פתיחת מייל, בקשת סניף חסר), ושומר ל-stats.json.
// באתר מוצג רק הסכום המצטבר "שימושים באתר" (total), מ-17.7.2026, לפי בקשת אמיר מ-29.12.2026. האתר קורא את הקובץ מענף stats (כדי לא לגרום לבנייה מחדש של האתר ולרענון אוטומטי אצל הצוות).
const fs = require('fs');
const BASE = 'https://cloud.umami.is/analytics/eu/api';
const SHARE_ID = 'q4hxx6QNVmyeoB8g';
const OUT = process.argv[2] || 'stats.json';
const PREV = process.argv[3]; // stats.json הקודם: ממנו ממשיכים את הסכום המצטבר
const FIRST = Date.UTC(2026, 6, 1); // לפני תחילת המדידה באוממי (17.7.2026)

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
  // הסכום המצטבר: base = כל השימושים עד baseUntil (נשמר אצלנו, כי אוממי עלול למחוק נתונים ישנים), ועליו מוסיפים מה שנספר מאז.
  // ימים שנסגרו לפני יותר מיממה עוברים ל-base, כך שלא תלויים יותר באוממי בשבילם
  const uses = async (a, b) => (await get('metrics?type=event&limit=5000', a, b)).filter(e => isCopy(e.x)).reduce((s, e) => s + Number(e.y), 0);
  let old = {};
  if (PREV && fs.existsSync(PREV)) old = JSON.parse(fs.readFileSync(PREV, 'utf8'));
  let base = Number(old.base) || 0, baseUntil = Number(old.baseUntil) || FIRST;
  const closeAt = ilMidnight(ilMidnight(now) - 12 * 36e5); // חצות של אתמול
  if (baseUntil < closeAt) { base += await uses(baseUntil, closeAt - 1); baseUntil = closeAt; }
  const total = Math.max(base + await uses(baseUntil, now), Number(old.total) || 0);
  if (!(total > 0)) throw new Error('bad total');
  if (!Number.isFinite(visits) || !Number.isFinite(copies)) throw new Error('bad numbers');
  fs.writeFileSync(OUT, JSON.stringify({ total, base, baseUntil, users, visits, copies, workdays: days.length, updated: new Date().toISOString() }, null, 1) + '\n');
  console.log({ total, base, users, visits, copies });
})().catch(e => { console.error(e.message); process.exitCode = 1; });
