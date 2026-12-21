/* בונה את bdika-data.json — נוסחי כל ההודעות כפי שהן מוצגות באתר, עבור דף הבדיקות (bdika.html).
   הרצה: node .github/scripts/build-review.js index.html bdika-data.json */
const { chromium } = require('playwright');
const crypto = require('crypto'), fs = require('fs'), path = require('path');
const [src = 'index.html', out = 'bdika-data.json'] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch();
  const pg = await b.newPage({ viewport: { width: 1400, height: 900 } });
  /* קבצים מקומיים בלבד: בלי Umami ובלי שליחות */
  await pg.route('**/*', r => r.request().url().startsWith('file:') ? r.continue() : r.abort());
  await pg.goto('file://' + path.resolve(src));
  await pg.waitForTimeout(2500);
  const rows = await pg.evaluate(() => {
    const P = { 'refund-panel-students': 'סטודנטים', 'refund-panel-shorttrain': 'הכשרה מקצועית', 'refund-panel-trum': 'טרום שיקום ותביעה',
      'refund-panel-claim': 'טרום שיקום ותביעה', 'refund-panel-docs': 'טרום שיקום ותביעה', 'eiva-panel-terror': 'איבה · נכים',
      'eiva-panel-family': 'איבה · משפחות', 'eiva-panel-kids': 'איבה · ילדים', 'eiva-panel-deptquery': 'הפניה למחלקות' };
    const S = { general: 'כללי', therapists: 'מטפלים וספקים', routing: 'הפניה למחלקות', consent: 'כללי', admin: 'כללי' };
    const clean = s => s.replace(/[ ]/g, ' ').replace(/[ \t]+\n/g, '\n').trim();
    return [...document.querySelectorAll('section.category .card')].map(c => {
      const body = c.querySelector('.card-body[id]') || c.querySelector('.refund-preview-text[id]');
      if (!body) return null;
      if (body.id === 'msg12') return null; /* הוראות הגעה: שמות הסניפים והכתובות לא מוצגים בדף הבדיקות (לבקשת אמיר) */
      const t = c.querySelector('.card-toggle-title');
      const panel = [...function* () { for (let e = c; e; e = e.parentElement) yield e.id; }()].find(id => P[id]);
      const boxes = [...c.querySelectorAll('input[type=checkbox]')];
      boxes.forEach(x => { if (!x.checked) x.click(); });
      const pills = [...c.querySelectorAll('.branch-pill:not(.branch-pill-add):not([data-branch-group])')];
      const texts = [];
      if (pills.length) pills.forEach(p => { p.click(); texts.push({ n: p.textContent.trim(), t: clean(body.textContent) }); });
      else texts.push({ n: '', t: clean(body.textContent) });
      return { id: body.id, title: ((t && (t.dataset.orig || t.textContent)) || '').replace(/\s+/g, ' ').trim(),
        g: P[panel] || S[c.closest('section').id] || 'כללי', all: boxes.length > 0, texts,
        notes: [...c.querySelectorAll('.staff-note, .refund-scope-note')].map(n => { const d = n.cloneNode(true); d.querySelectorAll('br').forEach(x => x.replaceWith('\n')); return clean(d.textContent); }) };
    }).filter(Boolean);
  });
  await b.close();
  /* הודעה זהה שמופיעה בכמה מקומות נבדקת פעם אחת */
  const items = [], seen = {};
  rows.forEach(r => {
    r.h = crypto.createHash('sha1').update(JSON.stringify(r.texts)).digest('hex').slice(0, 8);
    if (seen[r.h]) { if (!seen[r.h].also.includes(r.g)) seen[r.h].also.push(r.g); return; }
    r.also = []; seen[r.h] = r; items.push(r);
  });
  items.forEach(i => { i.also = i.also.filter(g => g !== i.g); });
  const bad = items.filter(i => !i.title || i.texts.some(t => t.t.length < 40 || /\{\{|undefined|NaN/.test(t.t)));
  if (items.length < 30 || bad.length) { console.error('בעיה בנתונים', items.length, bad.map(x => x.id)); process.exit(1); }
  fs.writeFileSync(out, JSON.stringify({ items }, null, 1) + '\n');
  console.log(rows.length + ' כרטיסים, ' + items.length + ' הודעות לבדיקה');
})();
