/* Shared code for the map page and the admin page */
(() => {
'use strict';

// [ISO alpha-2, ISO numeric (world-atlas id), name, population in millions (approx.)]
const META = [
  ['KZ','398','Kazakhstan',20.3],['UZ','860','Uzbekistan',36.4],['KG','417','Kyrgyzstan',7.1],['TJ','762','Tajikistan',10.1],['TM','795','Turkmenistan',6.5],['MN','496','Mongolia',3.4],
  ['RU','643','Russia',144],['UA','804','Ukraine',37],['BY','112','Belarus',9.2],['GE','268','Georgia',3.7],['AM','051','Armenia',3.0],['AZ','031','Azerbaijan',10.4],
  ['TR','792','Türkiye',85.3],['DE','276','Germany',84.5],['FR','250','France',68.2],['GB','826','United Kingdom',68.3],['ES','724','Spain',48.6],['IT','380','Italy',59.0],
  ['PT','620','Portugal',10.5],['IE','372','Ireland',5.3],['NL','528','Netherlands',17.9],['BE','056','Belgium',11.8],['CH','756','Switzerland',8.9],['AT','040','Austria',9.1],
  ['DK','208','Denmark',5.9],['PL','616','Poland',36.7],['CZ','203','Czechia',10.9],['SK','703','Slovakia',5.4],['HU','348','Hungary',9.6],['RO','642','Romania',19.0],
  ['BG','100','Bulgaria',6.4],['RS','688','Serbia',6.6],['HR','191','Croatia',3.9],['GR','300','Greece',10.4],['SE','752','Sweden',10.6],['NO','578','Norway',5.5],
  ['FI','246','Finland',5.6],['IS','352','Iceland',0.39],['EE','233','Estonia',1.37],['LV','428','Latvia',1.88],['LT','440','Lithuania',2.86],['MD','498','Moldova',2.5],
  ['US','840','United States',335],['CA','124','Canada',40.1],['MX','484','Mexico',129],['CU','192','Cuba',11.0],['GT','320','Guatemala',18.1],['DO','214','Dominican Republic',11.3],
  ['BR','076','Brazil',216],['AR','032','Argentina',46.7],['CL','152','Chile',19.6],['CO','170','Colombia',52.1],['PE','604','Peru',34.4],['EC','218','Ecuador',18.2],
  ['VE','862','Venezuela',28.3],['BO','068','Bolivia',12.4],['PY','600','Paraguay',6.9],['UY','858','Uruguay',3.4],
  ['IN','356','India',1429],['PK','586','Pakistan',240],['BD','050','Bangladesh',173],['LK','144','Sri Lanka',22.0],['NP','524','Nepal',30.9],['AF','004','Afghanistan',41.5],
  ['CN','156','China',1410],['JP','392','Japan',124],['KR','410','South Korea',51.7],['TW','158','Taiwan',23.4],['ID','360','Indonesia',278],['PH','608','Philippines',117],
  ['VN','704','Vietnam',99.5],['TH','764','Thailand',71.8],['MY','458','Malaysia',34.3],['MM','104','Myanmar',54.6],['KH','116','Cambodia',16.9],
  ['AU','036','Australia',26.6],['NZ','554','New Zealand',5.2],
  ['NG','566','Nigeria',224],['EG','818','Egypt',113],['ZA','710','South Africa',62.4],['KE','404','Kenya',55.1],['MA','504','Morocco',37.8],['DZ','012','Algeria',45.6],
  ['TN','788','Tunisia',12.5],['ET','231','Ethiopia',126],['GH','288','Ghana',34.1],['TZ','834','Tanzania',67.4],['UG','800','Uganda',48.6],['AO','024','Angola',36.7],
  ['SN','686','Senegal',17.8],['CI','384',"Côte d'Ivoire",28.9],['CM','120','Cameroon',28.6],
  ['SA','682','Saudi Arabia',36.9],['AE','784','United Arab Emirates',9.5],['QA','634','Qatar',2.7],['KW','414','Kuwait',4.3],['OM','512','Oman',4.6],['JO','400','Jordan',11.3],
  ['IR','364','Iran',89.2],['IQ','368','Iraq',45.5],['IL','376','Israel',9.8],['SY','760','Syria',23.2],['YE','887','Yemen',34.4],['LB','422','Lebanon',5.4]
];
// Rivalries the site never suggests and never headlines
const BLOCKED = [['RU','UA'],['AM','AZ'],['IN','PK'],['SA','IR'],['IL','IR'],['IL','SY'],['IL','LB'],['GR','TR'],['KR','JP'],['CN','JP'],['CN','TW'],['RS','HR']];
const PACKS = [{n:1,price:1},{n:5,price:4},{n:25,price:15}];
const BAD_WORDS = ['fuck','shit','bitch','cunt','nazi','hitler','porn','whore'];

const $ = (s, root = document) => root.querySelector(s);
const fmt = new Intl.NumberFormat('en-US');
const fmt1n = new Intl.NumberFormat('en-US',{maximumFractionDigits:1,minimumFractionDigits:1});
const fmt2n = new Intl.NumberFormat('en-US',{maximumFractionDigits:2,minimumFractionDigits:2});
// "per million" values start tiny: show two decimals below 1, so 1 dot in Kazakhstan reads 0.05, not 0.0
const fmt1 = {format: (v) => (Math.abs(v) < 1 ? fmt2n : fmt1n).format(v)};
const money = (n) => '$' + fmt.format(Number(n));
const flagOf = (a2) => a2 ? String.fromCodePoint(...[...a2].map(c => 0x1F1E6 + c.charCodeAt(0) - 65)) : '🌐';
const esc = (s) => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ordinal = (n) => '#' + fmt.format(n);
const isBlocked = (a, b) => !!a && !!b && BLOCKED.some(([x,y]) => (x===a && y===b) || (x===b && y===a));
const cleanName = (s) => String(s || '').trim().replace(/\s+/g, ' ');
const badName = (s) => BAD_WORDS.some(w => s.toLowerCase().includes(w));
const store = {
  get(k){ try { return localStorage.getItem(k); } catch(e){ return null; } },
  set(k,v){ try { localStorage.setItem(k,v); } catch(e){} },
  getJSON(k, d){ try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch(e){ return d; } },
  setJSON(k, v){ try { localStorage.setItem(k, JSON.stringify(v)); } catch(e){} }
};
let toastTimer;
function toast(msg){
  const t = $('#toast'); if (!t) return;
  t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 2800);
}
function ago(t){
  const s = Math.round((Date.now() - new Date(t).getTime())/1000);
  if (s < 10) return 'now'; if (s < 60) return s + 's'; if (s < 3600) return Math.round(s/60) + 'm';
  if (s < 86400) return Math.round(s/3600) + 'h'; return Math.round(s/86400) + 'd';
}
// Seeded random, so every visitor sees an order's extra dots in the same places
function hashStr(s){ let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function rng(seed){ let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/* ---------- World map ---------- */
async function loadWorld(){
  const res = await fetch('countries-110m.json');
  if (!res.ok) throw new Error('map ' + res.status);
  const topo = await res.json();
  const all = topojson.feature(topo, topo.objects.countries).features.filter(f => f.id && f.id !== '010' && /^\d{3}$/.test(f.id));
  const landFC = {type:'FeatureCollection', features: all};
  const borders = topojson.mesh(topo, topo.objects.countries, (a, b) => a !== b);
  const metaById = new Map(META.map(m => [m[1], m]));
  const countries = all.map(f => {
    const m = metaById.get(f.id);
    return {id:f.id, a2:m ? m[0] : null, name:m ? m[2] : f.properties.name, pop:m ? m[3] : null, count:0, feature:f, bounds:d3.geoBounds(f)};
  });
  const byId = new Map(countries.map((c, i) => [c.id, i]));
  const byA2 = new Map(); countries.forEach((c, i) => { if (c.a2) byA2.set(c.a2, i); });
  return {landFC, borders, countries, byId, byA2};
}
function inBounds(c, lon, lat){
  const [[w,s],[e,n]] = c.bounds;
  if (lat < s || lat > n) return false;
  return w <= e ? (lon >= w && lon <= e) : (lon >= w || lon <= e);
}
function countryAt(countries, lon, lat){
  for (let i = 0; i < countries.length; i++) {
    const c = countries[i];
    if (inBounds(c, lon, lat) && d3.geoContains(c.feature, [lon, lat])) return i;
  }
  return -1;
}
// Rasterise a country once, then pick random pixels inside it
function makeSampler(landFC){
  const SW = 1200, SH = 585;
  const cv = document.createElement('canvas'); cv.width = SW; cv.height = SH;
  const ctx = cv.getContext('2d', {willReadFrequently:true});
  const proj = d3.geoNaturalEarth1().fitSize([SW, SH], landFC);
  const path = d3.geoPath(proj, ctx);
  const cache = new WeakMap();
  return function sample(c, rand = Math.random){
    let px = cache.get(c);
    if (!px) {
      const b = path.bounds(c.feature);
      const x0 = Math.max(0, Math.floor(b[0][0])), y0 = Math.max(0, Math.floor(b[0][1]));
      const x1 = Math.min(SW, Math.ceil(b[1][0])), y1 = Math.min(SH, Math.ceil(b[1][1]));
      const w = x1 - x0, h = y1 - y0; const list = [];
      if (w > 0 && h > 0) {
        ctx.clearRect(x0, y0, w, h);
        ctx.beginPath(); path(c.feature); ctx.fillStyle = '#000'; ctx.fill();
        const data = ctx.getImageData(x0, y0, w, h).data;
        for (let k = 0, n = w*h; k < n; k++) if (data[k*4+3] > 127) list.push(k);
        ctx.clearRect(x0, y0, w, h);
      }
      px = {list, w, x0, y0}; cache.set(c, px);
    }
    if (!px.list.length) return d3.geoCentroid(c.feature);
    const k = px.list[Math.floor(rand()*px.list.length)];
    return proj.invert([px.x0 + (k % px.w) + rand(), px.y0 + Math.floor(k / px.w) + rand()]);
  };
}

/* ---------- Backend: Supabase, or a test mode that lives in this browser ---------- */
const ERR_TEXT = {
  name_not_allowed: "This name can't be shown on the map. Choose another one.",
  too_many_orders: 'Too many orders right now. Try again in a few minutes.',
  not_admin: "This account can't confirm orders.",
  network: "Couldn't reach the server. Check your connection and try again."
};
function normErr(e){
  const m = String((e && (e.message || e.error_description)) || e || '');
  const code = Object.keys(ERR_TEXT).find(k => m.includes(k)) || 'network';
  const err = new Error(ERR_TEXT[code]); err.code = code; err.raw = m; return err;
}

function mockBackend(){
  const KEY = 'md-test-orders';
  const load = () => store.getJSON(KEY, []);
  const save = (v) => store.setJSON(KEY, v);
  const price = {1:1, 5:4, 25:15};
  return {
    mode: 'test',
    async createOrder({country, name, dots, lon, lat}){
      const n = cleanName(name);
      if (badName(n)) throw normErr('name_not_allowed');
      const orders = load();
      let code; do { code = 'MD-' + Math.random().toString(16).slice(2, 7).toUpperCase(); } while (orders.some(o => o.code === code));
      orders.push({id: crypto.randomUUID ? crypto.randomUUID() : code, code, country, name:n, dots, amount_usd:price[dots], lon, lat, status:'pending', created_at:new Date().toISOString(), decided_at:null});
      save(orders);
      return {code, amount: price[dots]};
    },
    async getDots(){
      return load().filter(o => o.status === 'confirmed')
        .sort((a,b) => String(a.decided_at).localeCompare(String(b.decided_at)))
        .map(({id,country,name,dots,lon,lat,decided_at}) => ({id,country,name,dots,lon,lat,decided_at}));
    },
    async orderStatus(code){ const o = load().find(x => x.code === code); return o ? o.status : null; },
    // admin
    async session(){ return {email:'test mode'}; },
    async signIn(){ return {email:'test mode'}; },
    async signOut(){},
    async isAdmin(){ return true; },
    async listOrders(status){
      return load().filter(o => o.status === status).sort((a,b) => b.created_at.localeCompare(a.created_at));
    },
    async decide(id, status){
      const orders = load(); const o = orders.find(x => x.id === id);
      if (o) { o.status = status; o.decided_at = status === 'pending' ? null : new Date().toISOString(); save(orders); }
    }
  };
}

function supabaseBackend(cfg){
  const sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {auth:{persistSession:true, autoRefreshToken:true}});
  const call = async (p) => { let r; try { r = await p; } catch (e) { throw normErr(e); } if (r.error) throw normErr(r.error); return r.data; };
  return {
    mode: 'live',
    async createOrder({country, name, dots, lon, lat}){
      const data = await call(sb.rpc('create_order', {p_country:country, p_name:name, p_dots:dots, p_lon:lon, p_lat:lat}));
      const row = Array.isArray(data) ? data[0] : data;
      return {code: row.code, amount: Number(row.amount_usd)};
    },
    async getDots(){ return (await call(sb.rpc('get_dots'))) || []; },
    async orderStatus(code){ return await call(sb.rpc('order_status', {p_code:code})); },
    async session(){ const {data} = await sb.auth.getSession(); return data.session ? {email:data.session.user.email, id:data.session.user.id} : null; },
    async signIn(email, password){
      const {data, error} = await sb.auth.signInWithPassword({email, password});
      if (error) { const e = new Error('Wrong email or password.'); e.code = 'auth'; throw e; }
      return {email:data.user.email, id:data.user.id};
    },
    async signOut(){ await sb.auth.signOut(); },
    async isAdmin(){
      const s = await this.session(); if (!s) return false;
      const data = await call(sb.from('admins').select('user_id').eq('user_id', s.id));
      return !!(data && data.length);
    },
    async listOrders(status){
      return await call(sb.from('orders').select('*').eq('status', status).order('created_at', {ascending:false}).limit(1000));
    },
    async decide(id, status){ await call(sb.rpc('decide_order', {p_id:id, p_status:status})); }
  };
}

function createBackend(){
  const cfg = window.MD_CONFIG || {};
  if (cfg.supabaseUrl && cfg.supabaseAnonKey && window.supabase) return supabaseBackend(cfg);
  return mockBackend();
}

window.MD = {META, BLOCKED, PACKS, $, fmt, fmt1, money, flagOf, esc, ordinal, isBlocked, cleanName, badName, store, toast, ago,
  hashStr, rng, loadWorld, countryAt, makeSampler, createBackend};
})();
