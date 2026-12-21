// מעקב כניסות לדף הניהול של טרום איבה (eiva/nihul.html) — לפי בקשת אמיר (21.12.2026)
// mode=check: שולף מ-Umami כמה צפיות היו בדף מתחילת היום (שעון ישראל) ומדפיס JSON
// mode=summary: אותו דבר + פירוט לפי שעה ועיר, לסיכום היומי
const BASE = 'https://cloud.umami.is/analytics/eu/api';
const SHARE_ID = 'q4hxx6QNVmyeoB8g';
const PAGE = 'eiva/nihul';
const mode = process.argv[2] || 'check';

const ilParts = ms => Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(ms)).map(x => [x.type, x.value]));
const ilMidnight = ms => { const p = ilParts(ms); const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second); return Date.UTC(+p.year, +p.month - 1, +p.day) - (asUtc - Math.floor(ms / 1000) * 1000); };

(async () => {
  const sh = await (await fetch(`${BASE}/share/${SHARE_ID}`)).json();
  if (!sh.token || !sh.websiteId) throw new Error('share: ' + JSON.stringify(sh).slice(0, 200));
  const headers = { 'x-umami-share-token': sh.token, 'x-umami-share-context': '1', accept: 'application/json' };
  const now = Date.now(), start = ilMidnight(now);
  const get = async (path, a = start, b = now) => {
    const r = await fetch(`${BASE}/websites/${sh.websiteId}/${path}&startAt=${a}&endAt=${b}`, { headers });
    const t = await r.text();
    if (!r.ok) throw new Error(`${path} -> ${r.status} ${t.slice(0, 200)}`);
    return JSON.parse(t);
  };
  const v = x => (x && typeof x === 'object') ? Number(x.value) : Number(x);
  const f = 'path=c.' + encodeURIComponent(PAGE);
  const st = await get('stats?' + f);
  const out = { views: v(st.pageviews) || 0, visitors: v(st.visitors) || 0 };
  if (mode === 'summary' && out.views > 0) {
    // פירוט לפי שעה (חלונות של שעה) ולפי עיר — אם Umami לא מחזיר, ממשיכים בלי
    out.hours = [];
    for (let h = 0; h < 24; h++) {
      const a = start + h * 36e5, b = Math.min(a + 36e5 - 1, now);
      if (a > now) break;
      try { const s = await get('stats?' + f, a, b); const n = v(s.pageviews) || 0; if (n) out.hours.push([String(h).padStart(2, '0') + ':00', n]); } catch (e) {}
    }
    try { out.cities = (await get('metrics?type=city&limit=20&' + f)).map(x => [x.x, Number(x.y)]); } catch (e) {}
  }
  console.log(JSON.stringify(out));
})().catch(e => { console.error(e.message); process.exitCode = 1; });
