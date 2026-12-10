// שולף מ-Umami (דרך קישור השיתוף הציבורי, בלי מפתח) את מספר הצפיות באתר מתחילת היום (שעון ישראל),
// ושומר ל-today-views.json — האתר קורא את הקובץ ומציג "היום כבר X צפיות באתר" (מחשב בלבד).
const fs = require('fs');
const SHARE_ID = 'q4hxx6QNVmyeoB8g';
const BASES = [
  // (ניסוי)
  'https://cloud.umami.is/analytics/eu/api',
  'https://cloud.umami.is/api',
  'https://cloud.umami.is/analytics/us/api',
  'https://api.umami.is/v1',
];
const OUT = 'today-views.json';
const log = [];

function israelMidnight() {
  // תאריך היום בישראל + ההפרש מ-UTC באותו רגע
  const now = new Date();
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(now).map(p => [p.type, p.value]));
  const asUtc = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second);
  const offset = asUtc - Math.floor(now.getTime() / 1000) * 1000;
  return { date: `${parts.year}-${parts.month}-${parts.day}`, start: Date.UTC(+parts.year, +parts.month - 1, +parts.day) - offset };
}
const num = v => (v && typeof v === 'object') ? Number(v.value) : Number(v);

async function tryBase(base, start, end) {
  const r1 = await fetch(`${base}/share/${SHARE_ID}`, { headers: { accept: 'application/json' } });
  const t1 = await r1.text();
  log.push(`${base}/share -> ${r1.status} ${t1.slice(0, 60)}`);
  if (!r1.ok) return null;
  let sh; try { sh = JSON.parse(t1); } catch { return null; }
  if (!sh.token || !sh.websiteId) return null;
  const variants = [
    { 'x-umami-share-token': sh.token },
    { authorization: 'Bearer ' + sh.token },
    { 'x-umami-share-token': sh.token, authorization: 'Bearer ' + sh.token },
    { 'x-umami-share-token': sh.token, 'x-umami-share-context': '1' },
  ];
  let r2, t2;
  for (const h of variants) {
    r2 = await fetch(`${base}/websites/${sh.websiteId}/stats?startAt=${start}&endAt=${end}`, { headers: { ...h, accept: 'application/json' } });
    t2 = await r2.text();
    log.push(`${base}/stats [${Object.keys(h).join('+')}] -> ${r2.status} ${t2.slice(0, 200)}`);
    if (r2.ok) break;
  }
  if (!r2.ok) return null;
  let st; try { st = JSON.parse(t2); } catch { return null; }
  const n = num(st.pageviews);
  return Number.isFinite(n) ? n : null;
}

(async () => {
  const { date, start } = israelMidnight();
  const end = Date.now();
  let n = null;
  for (const b of BASES) {
    try { n = await tryBase(b, start, end); } catch (e) { log.push(`${b} -> ERR ${e.message}`); }
    if (n !== null) break;
  }
  console.log(log.join('\n'));
  let prev = {}; try { prev = JSON.parse(fs.readFileSync(OUT, 'utf8')); } catch {}
  const out = n !== null
    ? { date, pageviews: n, updated: new Date().toISOString() }
    : { ...prev, error: log.join(' | ').slice(0, 1500), errorAt: new Date().toISOString() };
  fs.writeFileSync(OUT, JSON.stringify(out, null, 1) + '\n');
  if (n === null) process.exitCode = 1;
})();
