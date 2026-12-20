// מונה "ב-7 הימים האחרונים": שולף מ-Umami (דרך קישור השיתוף, בלי מפתח) כניסות לאתר התבניות
// והעתקות (העתקה + שליחה בוואטסאפ + התחלת צפייה בסרטון), ושומר ל-stats.json.
// האתר קורא את הקובץ מענף stats (כדי לא לגרום לבנייה מחדש של האתר ולרענון אוטומטי אצל הצוות).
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
  const end = Date.now(), start = end - 7 * 864e5;
  const get = async path => {
    const r = await fetch(`${BASE}/websites/${sh.websiteId}/${path}&startAt=${start}&endAt=${end}`, { headers });
    const t = await r.text();
    if (!r.ok) throw new Error(`${path} -> ${r.status} ${t.slice(0, 200)}`);
    return JSON.parse(t);
  };
  const st = await get('stats?path=c.%2FShikum-msg');
  const ev = await get('metrics?type=event&limit=2000');
  const v = x => (x && typeof x === 'object') ? Number(x.value) : Number(x);
  const visits = v(st.visits);
  const copies = ev.filter(e => isCopy(e.x)).reduce((s, e) => s + Number(e.y), 0);
  if (!Number.isFinite(visits) || !Number.isFinite(copies)) throw new Error('bad numbers');
  fs.writeFileSync(OUT, JSON.stringify({ visits, copies, days: 7, updated: new Date().toISOString() }, null, 1) + '\n');
  console.log({ visits, copies });
})().catch(e => { console.error(e.message); process.exitCode = 1; });
