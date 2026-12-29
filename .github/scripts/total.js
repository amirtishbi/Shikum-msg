const BASE='https://cloud.umami.is/analytics/eu/api',SHARE_ID='q4hxx6QNVmyeoB8g';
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


(async()=>{const sh=await(await fetch(`${BASE}/share/${SHARE_ID}`)).json();const headers={'x-umami-share-token':sh.token,'x-umami-share-context':'1',accept:'application/json'};
const get=async(p)=>{const r=await fetch(`${BASE}/websites/${sh.websiteId}/${p}`,{headers});const t=await r.text();if(!r.ok){console.log('ERR',p,r.status,t.slice(0,200));return null}return JSON.parse(t)};
console.log('range',JSON.stringify(await get('daterange')));
const now=Date.now(),all={};let tot=0;
for(let m=4;m<12;m++){const a=Date.UTC(2026,m,1)-3*36e5,b=Math.min(now,Date.UTC(2026,m+1,1)-3*36e5-1);if(a>now)break;
const ev=await get(`metrics?type=event&limit=2000&startAt=${a}&endAt=${b}`)||[];const st=await get(`stats?path=c.%2FShikum-msg&startAt=${a}&endAt=${b}`);
let u=0;for(const e of ev){all[e.x]=(all[e.x]||0)+Number(e.y);if(isCopy(e.x))u+=Number(e.y)}tot+=u;console.log('month',m+1,'uses',u,'events',ev.length,'stats',JSON.stringify(st))}
const w=await get(`metrics?type=event&limit=5000&startAt=${Date.UTC(2026,4,1)}&endAt=${now}`)||[];console.log('TOTAL months',tot,'whole',w.filter(e=>isCopy(e.x)).reduce((s,e)=>s+Number(e.y),0));
const g={};for(const[k,n]of Object.entries(all)){const p=(isCopy(k)?'IN  ':'OUT ')+k.split(':')[0];g[p]=(g[p]||0)+n}for(const[k,n]of Object.entries(g).sort((a,b)=>b[1]-a[1]))console.log(n,k)})();
