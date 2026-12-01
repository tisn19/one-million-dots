/* One Million Dots — map page */
(() => {
'use strict';
const {PACKS, $, fmt, fmt1, money, flagOf, esc, ordinal, isBlocked, cleanName, badName, store, toast, ago, hashStr, rng} = MD;
const cfg = window.MD_CONFIG || {};
const backend = MD.createBackend();
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const POLL_MS = 30000;

let countries = [], byId, byA2, landFC, borders, sample;
let dots = [];                       // {lon,lat,ci,mine,x,y}
let confirmed = [];                  // confirmed orders, oldest first
const applied = new Set();           // order ids already on the map
const news = [];                     // overtake headlines seen while the page is open {t, html, flag}
let myOrders = store.getJSON('md-my-orders', []);   // {code,country,name,dots,amount,lon,lat,status,created}
let homeIdx = -1, mode = 'total', hoverIdx = -1, pending = null, pulses = [];
let T = {}, proj, geoPath, W = 0, H = 0, DPR = 1;
const baseCv = $('#base'), fxCv = $('#fx');
const bctx = baseCv.getContext('2d'), fctx = fxCv.getContext('2d');

if (backend.mode === 'test') $('#test-notice').hidden = false;
if (cfg.contactEmail) $('#contact').textContent = 'Questions or refunds: ' + cfg.contactEmail;

function readTheme(){
  const cs = getComputedStyle(document.documentElement);
  const g = (n) => cs.getPropertyValue(n).trim();
  T = {ocean:g('--ocean'), land:g('--land'), edge:g('--land-edge'), grid:g('--grid'), dot:g('--dot'),
       home:g('--home'), rival:g('--rival'), homeSoft:g('--home-soft'), rivalSoft:g('--rival-soft'), fg:g('--fg'), surface:g('--surface')};
}

/* ---------- Ranking ---------- */
function ranking(m = 'total'){
  const list = countries.filter((c, i) => c.count > 0 || i === homeIdx);
  if (m === 'capita') return list.filter(c => c.pop && c.count >= 20).sort((a,b) => b.count/b.pop - a.count/a.pop || a.name.localeCompare(b.name));
  return list.sort((a,b) => b.count - a.count || a.name.localeCompare(b.name));
}
function rivalOf(idx){
  const r = ranking('total'); const me = countries[idx]; const pos = r.indexOf(me);
  for (let j = pos - 1; j >= 0; j--) if (r[j].count > 0 && !isBlocked(me.a2, r[j].a2)) return {c:r[j], ahead:true, rank:j+1};
  for (let j = pos + 1; j < r.length; j++) if (r[j].count > 0 && !isBlocked(me.a2, r[j].a2)) return {c:r[j], ahead:false, rank:j+1};
  return null;
}
const rankOf = (c) => c.count > 0 ? ranking('total').indexOf(c) + 1 : 0;
const totalDots = () => countries.reduce((s,c) => s + c.count, 0);

/* ---------- Orders → dots ---------- */
const isMine = (o) => myOrders.some(m => m.country === o.country && m.lon === o.lon && m.lat === o.lat);
function addDot(ci, ll, mine){
  const d = {lon:ll[0], lat:ll[1], ci, mine:!!mine, x:0, y:0};
  if (proj) { const p = proj(ll); d.x = p[0]; d.y = p[1]; }
  dots.push(d); return d;
}
function applyOrder(o, live){
  if (applied.has(o.id)) return;
  const ci = byId.get(o.country); if (ci === undefined) return;
  applied.add(o.id); confirmed.push(o);
  const c = countries[ci];
  const before = live ? ranking('total') : null;
  const oldPos = before ? before.indexOf(c) : -1;
  c.count += o.dots;
  const mine = isMine(o);
  const r = rng(hashStr(o.id));
  const first = addDot(ci, [o.lon, o.lat], mine);
  for (let k = 1; k < o.dots; k++) addDot(ci, sample(c, r), mine);
  if (!live) return;
  pulse(first, ci === homeIdx || mine ? T.home : T.dot);
  const after = ranking('total'); const newPos = after.indexOf(c);
  if (newPos < oldPos || (oldPos === -1 && newPos >= 0)) {
    const below = after[newPos + 1];
    if (below && below.count > 0 && newPos < 40 && !isBlocked(c.a2, below.a2)) {
      news.push({t:new Date().toISOString(), flag:flagOf(c.a2), html:esc(c.name) + ' passed <span class="flag">' + flagOf(below.a2) + '</span> ' + esc(below.name) + ' and is now ' + ordinal(newPos + 1)});
    }
  }
}

/* ---------- Drawing ---------- */
function resize(){
  const r = $('#map').getBoundingClientRect();
  W = Math.max(1, r.width); H = Math.max(1, r.height); DPR = Math.min(window.devicePixelRatio || 1, 2);
  for (const cv of [baseCv, fxCv]) { cv.width = Math.round(W*DPR); cv.height = Math.round(H*DPR); }
  proj = d3.geoNaturalEarth1().fitExtent([[6,6],[W-6,H-6]], landFC);
  geoPath = d3.geoPath(proj, bctx);
  for (const d of dots) { const p = proj([d.lon, d.lat]); d.x = p[0]; d.y = p[1]; }
  drawBase();
}
function drawBase(){
  if (!proj) return;
  const rv = homeIdx >= 0 ? rivalOf(homeIdx) : null;
  const rivalIdx = rv ? countries.indexOf(rv.c) : -1;
  bctx.setTransform(DPR,0,0,DPR,0,0);
  bctx.clearRect(0,0,W,H);
  bctx.fillStyle = T.ocean; bctx.fillRect(0,0,W,H);
  bctx.beginPath(); geoPath(d3.geoGraticule10()); bctx.strokeStyle = T.grid; bctx.lineWidth = 1; bctx.stroke();
  bctx.beginPath(); geoPath(landFC); bctx.fillStyle = T.land; bctx.fill();
  const tint = (i, col) => { if (i < 0) return; bctx.beginPath(); geoPath(countries[i].feature); bctx.fillStyle = col; bctx.fill(); };
  tint(homeIdx, T.homeSoft); tint(rivalIdx, T.rivalSoft);
  if (hoverIdx >= 0) tint(hoverIdx, T.grid);
  bctx.beginPath(); geoPath(borders); bctx.strokeStyle = T.edge; bctx.lineWidth = .7; bctx.stroke();
  if (hoverIdx >= 0) { bctx.beginPath(); geoPath(countries[hoverIdx].feature); bctx.strokeStyle = T.fg; bctx.globalAlpha = .55; bctx.lineWidth = 1.2; bctx.stroke(); bctx.globalAlpha = 1; }

  const s = Math.max(1.6, W/700);
  const pass = (filter, color, alpha) => {
    bctx.fillStyle = color; bctx.globalAlpha = alpha;
    for (const d of dots) if (filter(d)) { bctx.beginPath(); bctx.arc(d.x, d.y, s, 0, Math.PI*2); bctx.fill(); }
  };
  pass(d => d.ci !== homeIdx && d.ci !== rivalIdx && !d.mine, T.dot, .75);
  pass(d => d.ci === rivalIdx && !d.mine, T.rival, .9);
  pass(d => d.ci === homeIdx && !d.mine, T.home, .9);
  bctx.globalAlpha = 1;
  for (const d of dots) if (d.mine) {
    bctx.beginPath(); bctx.arc(d.x, d.y, s*1.9, 0, Math.PI*2);
    bctx.fillStyle = T.home; bctx.fill(); bctx.lineWidth = 1.5; bctx.strokeStyle = T.surface; bctx.stroke();
  }
  // Your orders still waiting for the payment check: hollow rings, only you see them
  let anyPending = false;
  for (const m of myOrders) {
    if (m.status !== 'pending') continue; anyPending = true;
    const p = proj([m.lon, m.lat]);
    bctx.beginPath(); bctx.arc(p[0], p[1], s*2.4, 0, Math.PI*2);
    bctx.setLineDash([3,2]); bctx.lineWidth = 1.6; bctx.strokeStyle = T.home; bctx.stroke(); bctx.setLineDash([]);
  }
  $('#lg-pend').hidden = !anyPending;
}
let fxRunning = false;
function kickFx(){ if (!fxRunning) { fxRunning = true; requestAnimationFrame(fxFrame); } }
function fxFrame(now){
  fctx.setTransform(DPR,0,0,DPR,0,0);
  fctx.clearRect(0,0,W,H);
  pulses = pulses.filter(p => now - p.t0 < 1300);
  for (const p of pulses) {
    const k = (now - p.t0) / 1300;
    fctx.beginPath(); fctx.arc(p.x, p.y, 2 + k*16, 0, Math.PI*2);
    fctx.strokeStyle = p.color; fctx.globalAlpha = 1 - k; fctx.lineWidth = 1.5; fctx.stroke();
  }
  fctx.globalAlpha = 1;
  if (pending && proj) {
    const [x,y] = proj([pending.lon, pending.lat]);
    fctx.beginPath(); fctx.arc(x, y, 6, 0, Math.PI*2); fctx.fillStyle = T.home; fctx.fill();
    fctx.lineWidth = 2; fctx.strokeStyle = T.surface; fctx.stroke();
    fctx.beginPath(); fctx.arc(x, y, 11, 0, Math.PI*2); fctx.strokeStyle = T.home; fctx.lineWidth = 1.5; fctx.stroke();
  }
  if (pulses.length || pending) requestAnimationFrame(fxFrame); else { fxRunning = false; fctx.clearRect(0,0,W,H); }
}
function pulse(d, color){
  if (reduceMotion || !proj) return;
  pulses.push({x:d.x, y:d.y, t0:performance.now(), color}); kickFx();
}

/* ---------- Panels ---------- */
function renderCounter(){
  const total = totalDots();
  $('#total').textContent = fmt.format(total);
  $('#progress').style.width = Math.max(0.3, total/1e6*100) + '%';
  $('#countries').textContent = countries.filter(c => c.count > 0).length;
  $('#map-empty').hidden = total > 0;
}
function renderTeam(){
  const me = countries[homeIdx]; if (!me) return;
  const rank = rankOf(me);
  $('#team-flag').textContent = flagOf(me.a2);
  $('#team-rank').innerHTML = rank ? esc(ordinal(rank)) + '<small>' + esc(me.name) + '</small>' : '<small style="margin:0">' + esc(me.name) + '</small>';
  $('#team-meta').textContent = me.count
    ? fmt.format(me.count) + (me.count === 1 ? ' dot' : ' dots') + (me.pop ? ' · ' + fmt1.format(me.count/me.pop) + ' per million people' : '')
    : 'Not on the board yet';
  $('#team-add').textContent = 'Add dots for ' + me.name;
  $('#lg-home').textContent = me.name;
  const rv = rivalOf(homeIdx); const line = $('#rival-line');
  $('#duel-wrap').hidden = !rv;
  if (!rv) {
    line.textContent = totalDots() ? 'Nobody to race yet. Keep adding dots.' : 'No dots anywhere yet. Put the first one on the map for ' + me.name + '.';
    $('#lg-rival').textContent = 'Country to beat'; return;
  }
  const r = rv.c;
  $('#lg-rival').textContent = r.name;
  if (rv.ahead) {
    const need = r.count - me.count + 1;
    line.innerHTML = '<strong>' + fmt.format(need) + '</strong> ' + (need === 1 ? 'dot' : 'dots') + ' to pass <span class="flag">' + flagOf(r.a2) + '</span> ' + esc(r.name) + ' (' + ordinal(rv.rank) + ')';
  } else {
    line.innerHTML = 'You lead <span class="flag">' + flagOf(r.a2) + '</span> ' + esc(r.name) + ' by <strong>' + fmt.format(me.count - r.count) + '</strong>. Hold the line.';
  }
  const sum = me.count + r.count || 1;
  $('#duel-a-bar').style.flex = String(Math.max(me.count, 0.02*sum) / sum);
  $('#duel-b-bar').style.flex = String(r.count / sum);
  $('#duel-a').textContent = me.name + ' ' + fmt.format(me.count);
  $('#duel-b').textContent = fmt.format(r.count) + ' ' + r.name;
}
function renderBoard(){
  const r = ranking(mode).filter(c => c.count > 0);
  const rv = homeIdx >= 0 ? rivalOf(homeIdx) : null;
  const me = countries[homeIdx];
  const val = (c) => mode === 'capita' ? c.count / c.pop : c.count;
  const show = (c) => mode === 'capita' ? fmt1.format(val(c)) : fmt.format(c.count);
  const max = r.length ? val(r[0]) : 1;
  const row = (c, i) => {
    const cls = c === me ? 'is-home' : (rv && c === rv.c ? 'is-rival' : '');
    return '<li class="' + cls + '"><span class="bar" style="width:' + (val(c)/max*100).toFixed(1) + '%"></span>' +
      '<span class="rk">' + (i+1) + '</span><span class="flag">' + flagOf(c.a2) + '</span>' +
      '<span class="nm">' + esc(c.name) + '</span><span class="val">' + show(c) + '</span></li>';
  };
  let html = r.slice(0, 12).map(row).join('');
  const myPos = r.indexOf(me);
  if (myPos >= 12) {
    html += '<li class="gap" aria-hidden="true"></li>';
    if (myPos - 1 >= 12) html += row(r[myPos-1], myPos-1);
    html += row(me, myPos);
  }
  $('#board').innerHTML = html;
  $('#board-note').textContent = !r.length
    ? (mode === 'capita' ? 'Countries show up here once they have 20 dots.' : 'No countries on the board yet.')
    : mode === 'capita' ? 'Dots per million people, for countries with at least 20 dots. Small countries can win this one.' : 'Top 12 by total dots.';
}
function renderFeed(){
  const items = confirmed.slice(-14).map(o => {
    const c = countries[byId.get(o.country)];
    return {t:o.decided_at, flag:flagOf(c.a2), html:esc(o.name) + ' added ' + o.dots + (o.dots === 1 ? ' dot' : ' dots') + ' for ' + esc(c.name)};
  }).concat(news.slice(-6).map(n => Object.assign({cls:'overtake'}, n)));
  items.sort((a,b) => String(b.t).localeCompare(String(a.t)));
  $('#feed').innerHTML = items.slice(0, 14).map(f =>
    '<li class="' + (f.cls || '') + '"><span class="flag">' + f.flag + '</span><span class="txt">' + f.html + '</span><span class="t">' + ago(f.t) + '</span></li>').join('');
  $('#feed-empty').hidden = items.length > 0;
}
const STATUS = {pending:'Waiting for payment check', confirmed:'On the map', rejected:'Not confirmed'};
function renderMy(){
  $('#my-panel').hidden = !myOrders.length;
  $('#my-orders').innerHTML = myOrders.slice().reverse().map((m, i) => {
    const c = countries[byId.get(m.country)];
    const idx = myOrders.length - 1 - i;
    const act = m.status === 'pending'
      ? '<button class="btn sm" type="button" data-pay="' + idx + '">' + (AUTO_PAY ? 'Pay now' : 'Payment details') + '</button>'
      : m.status === 'confirmed' ? '<button class="btn sm" type="button" data-share="' + idx + '">Share</button>' : '';
    return '<li><span class="o-main"><span class="flag">' + flagOf(c && c.a2) + '</span> ' + m.dots + (m.dots === 1 ? ' dot' : ' dots') + ' as “' + esc(m.name) + '”</span>' + act +
      '<span class="o-sub"><span class="pill ' + esc(m.status) + '">' + (m.status === 'pending' && AUTO_PAY ? 'Waiting for payment' : STATUS[m.status]) + '</span><span class="num">' + esc(m.code) + '</span><span>' + money(m.amount) + '</span></span></li>';
  }).join('');
}
function renderAll(){ renderCounter(); renderTeam(); renderBoard(); renderFeed(); renderMy(); }

/* ---------- Map interaction ---------- */
const mapEl = $('#map'), tip = $('#tip');
function eventLonLat(ev){
  const r = mapEl.getBoundingClientRect();
  const x = ev.clientX - r.left, y = ev.clientY - r.top;
  return {x, y, ll: proj.invert([x, y])};
}
let hoverRaf = 0, lastEv = null;
mapEl.addEventListener('pointermove', (ev) => {
  if (!proj || ev.pointerType === 'touch') return;
  lastEv = ev; if (hoverRaf) return;
  hoverRaf = requestAnimationFrame(() => {
    hoverRaf = 0;
    const {x, y, ll} = eventLonLat(lastEv);
    const i = ll ? MD.countryAt(countries, ll[0], ll[1]) : -1;
    if (i !== hoverIdx) { hoverIdx = i; drawBase(); }
    if (i >= 0) {
      const c = countries[i]; const rk = rankOf(c);
      tip.innerHTML = '<span class="flag">' + flagOf(c.a2) + '</span> <strong>' + esc(c.name) + '</strong> · ' + fmt.format(c.count) + (c.count === 1 ? ' dot' : ' dots') + (rk ? ' · ' + ordinal(rk) : '');
      tip.style.left = Math.min(Math.max(x, 90), W - 90) + 'px'; tip.style.top = Math.max(y, 40) + 'px';
      tip.hidden = false;
    } else tip.hidden = true;
  });
});
mapEl.addEventListener('pointerleave', () => { tip.hidden = true; if (hoverIdx !== -1) { hoverIdx = -1; drawBase(); } });
mapEl.addEventListener('click', (ev) => {
  if (!proj) return;
  const {ll} = eventLonLat(ev);
  const i = ll ? MD.countryAt(countries, ll[0], ll[1]) : -1;
  if (i < 0) { toast('Tap a country to place your dot there.'); return; }
  openBuy(i, ll);
});

/* ---------- Buy → pay ---------- */
const buyDlg = $('#buy'), payDlg = $('#pay'), shareDlg = $('#share');
function fillCountrySelect(sel){
  sel.innerHTML = countries.map((c,i) => [c.name, i]).sort((a,b) => a[0].localeCompare(b[0]))
    .map(([n,i]) => '<option value="' + i + '">' + esc(n) + '</option>').join('');
}
const currentPack = () => PACKS[+document.querySelector('input[name="pack"]:checked').value];
function updateSummary(){
  const c = countries[+$('#buy-country').value]; const p = currentPack();
  const next = c.count + p.n;
  const others = ranking('total').filter(x => x !== c && x.count > 0);
  const pos = others.filter(x => x.count >= next).length + 1;
  const ahead = others.filter(x => x.count >= next && !isBlocked(c.a2, x.a2)).pop();
  let s = 'Once confirmed, <span class="flag">' + flagOf(c.a2) + '</span> ' + esc(c.name) + ' will have <b class="num">' + fmt.format(next) + '</b> ' + (next === 1 ? 'dot' : 'dots') + ', ' + ordinal(pos) + ' in the world.';
  if (ahead) { const need = ahead.count - next + 1; s += ' Then ' + fmt.format(need) + ' more to pass ' + esc(ahead.name) + '.'; }
  $('#buy-summary').innerHTML = s;
  $('#buy-next').textContent = 'Continue to payment · ' + money(p.price);
}
function openBuy(ci, ll){
  pending = ll ? {lon:ll[0], lat:ll[1], ci} : null; kickFx();
  $('#buy-country').value = String(ci);
  $('#buy-err').textContent = '';
  const saved = store.get('md-name'); if (saved && !$('#buy-name').value) $('#buy-name').value = saved;
  updateSummary();
  buyDlg.showModal();
  setTimeout(() => $('#buy-name').focus(), 30);
}
$('#buy-country').addEventListener('change', () => { const ci = +$('#buy-country').value; if (pending && pending.ci !== ci) pending = null; updateSummary(); });
document.querySelectorAll('input[name="pack"]').forEach(r => r.addEventListener('change', updateSummary));
buyDlg.addEventListener('close', () => { pending = null; kickFx(); });
document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => b.closest('dialog').close()));
for (const dlg of [buyDlg, payDlg, shareDlg]) dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });

$('#buy-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const err = $('#buy-err');
  const name = cleanName($('#buy-name').value);
  if (name.length < 2) { err.textContent = 'Type a name with at least 2 characters.'; $('#buy-name').focus(); return; }
  if (badName(name)) { err.textContent = "This name can't be shown on the map. Choose another one."; $('#buy-name').focus(); return; }
  if (!$('#buy-terms').checked) { err.textContent = 'Tick the box to agree to the terms.'; return; }
  err.textContent = '';
  store.set('md-name', name);
  const ci = +$('#buy-country').value; const c = countries[ci]; const p = currentPack();
  const ll = pending && pending.ci === ci ? [pending.lon, pending.lat] : sample(c);
  const btn = $('#buy-next'); btn.disabled = true; btn.textContent = 'Creating your order…';
  try {
    const res = await backend.createOrder({country:c.id, name, dots:p.n, lon:ll[0], lat:ll[1]});
    myOrders.push({code:res.code, country:c.id, name, dots:p.n, amount:res.amount, lon:ll[0], lat:ll[1], status:'pending', created:new Date().toISOString()});
    store.setJSON('md-my-orders', myOrders);
    if (homeIdx !== ci) setHome(ci, false);
    pending = null;
    buyDlg.close();
    drawBase(); renderMy();
    openPay(myOrders.length - 1);
  } catch (ex) {
    err.textContent = ex.message || "Couldn't create the order. Try again.";
  } finally {
    btn.disabled = false; updateSummary();
  }
});

/* ---------- Automatic payment: PayPal Checkout through the `paypal` server function ---------- */
const AUTO_PAY = !!cfg.paypalClientId && backend.mode === 'live';
const FN_URL = String(cfg.supabaseUrl || '').replace(/\/$/, '') + '/functions/v1/paypal';
const PAY_ERR = {
  INSTRUMENT_DECLINED: 'This payment was declined. Try another card or payment method.',
  not_pending: 'This order is already paid or closed. Check Your orders.',
  verify_failed: "We couldn't verify this payment. If money was taken, write to us with your order code.",
  not_configured: "Payments aren't switched on yet. Try again later.",
  not_found: "We couldn't find this order. Place your dot again."
};
let sdkPromise = null, ppButtons = null;
function loadPayPal(){
  if (window.paypal) return Promise.resolve(window.paypal);
  if (!sdkPromise) sdkPromise = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://www.paypal.com/sdk/js?client-id=' + encodeURIComponent(cfg.paypalClientId) + '&currency=USD&intent=capture&components=buttons';
    s.onload = () => window.paypal ? resolve(window.paypal) : reject(new Error('paypal_sdk'));
    s.onerror = () => { sdkPromise = null; reject(new Error('paypal_sdk')); };
    document.head.appendChild(s);
  });
  return sdkPromise;
}
async function callPay(action, payload){
  let r;
  try {
    r = await fetch(FN_URL, {method:'POST', headers:{'content-type':'application/json', apikey: cfg.supabaseAnonKey}, body: JSON.stringify(Object.assign({action}, payload))});
  } catch (e) { const err = new Error('network'); err.code = 'network'; throw err; }
  let data = {}; try { data = await r.json(); } catch (e) {}
  if (!r.ok && r.status !== 202) { const err = new Error(data.error || 'server'); err.code = data.error || 'server'; throw err; }
  return data;
}
function payStatus(text){ const s = $('#pay-status'); s.textContent = text || ''; s.hidden = !text; }
async function onPaid(idx){
  const m = myOrders[idx];
  m.status = 'confirmed'; store.setJSON('md-my-orders', myOrders);
  payDlg.close();
  await refresh(true);
  toast('Paid. Your dot is on the map.');
  openShare(idx);
}
async function renderButtons(idx){
  const m = myOrders[idx]; const box = $('#pp-buttons');
  $('#pay-err').textContent = ''; payStatus('');
  box.innerHTML = '<p class="fine">Loading PayPal…</p>';
  try { await loadPayPal(); }
  catch (e) {
    box.innerHTML = '';
    $('#pay-err').textContent = "PayPal didn't load. Check your connection, or use the PayPal link below.";
    $('#pay-manual').hidden = false; return;
  }
  if (ppButtons && ppButtons.close) { try { ppButtons.close(); } catch (e) {} }
  box.innerHTML = '';
  ppButtons = window.paypal.Buttons({
    style: {layout:'vertical', color:'gold', shape:'rect', label:'pay', height:45},
    createOrder: async () => {
      $('#pay-err').textContent = '';
      const r = await callPay('create', {code: m.code});
      return r.id;
    },
    onApprove: async (data, actions) => {
      payStatus('Confirming your payment…');
      try {
        const r = await callPay('capture', {code: m.code, paypalOrderId: data.orderID});
        if (r.status === 'confirmed') return onPaid(idx);
        payStatus('PayPal is still checking this payment. Your dot appears once it clears. You can close this window.');
      } catch (e) {
        if (e.code === 'INSTRUMENT_DECLINED') { payStatus(''); return actions.restart(); }
        payStatus('');
        $('#pay-err').textContent = PAY_ERR[e.code] || "Something went wrong while confirming. If money was taken, write to us with your order code.";
      }
    },
    onCancel: () => { $('#pay-err').textContent = 'Payment cancelled. Your order is saved, so you can pay later from Your orders.'; },
    onError: (err) => {
      console.error(err);
      payStatus('');
      $('#pay-err').textContent = PAY_ERR[err && err.message] || "PayPal couldn't start the payment. Try again in a moment.";
    }
  });
  try { await ppButtons.render(box); }
  catch (e) { console.error(e); $('#pay-err').textContent = "PayPal buttons couldn't be shown. Use the PayPal link below."; $('#pay-manual').hidden = false; }
}

function openPay(idx){
  const m = myOrders[idx]; if (!m) return;
  $('#pay-amount').textContent = money(m.amount);
  $('#pay-amount-2').textContent = money(m.amount) + ' USD';
  $('#pay-code').textContent = m.code; $('#pay-code-2').textContent = m.code;
  $('#pay-auto').hidden = !AUTO_PAY;
  $('#pay-manual').hidden = AUTO_PAY;
  $('#pay-done').textContent = AUTO_PAY ? 'Pay later' : 'Done';
  if (AUTO_PAY) {
    const c = countries[byId.get(m.country)];
    $('#pay-what').innerHTML = m.dots + (m.dots === 1 ? ' dot' : ' dots') + ' for <span class="flag">' + flagOf(c && c.a2) + '</span> ' + esc(c ? c.name : '') + ' as “' + esc(m.name) + '”';
    $('#pay-code-auto').textContent = m.code;
  }
  const link = $('#pay-link');
  if (cfg.paypalMe) {
    link.href = 'https://paypal.me/' + encodeURIComponent(cfg.paypalMe) + '/' + encodeURIComponent(String(m.amount)) + 'USD';
    link.removeAttribute('aria-disabled'); $('#pay-missing').hidden = true;
    if (cfg.payeeLabel) { $('#payee').textContent = 'PayPal shows the recipient as ' + cfg.payeeLabel + '. That is the One Million Dots account.'; $('#payee').hidden = false; }
  } else {
    link.href = '#'; link.setAttribute('aria-disabled', 'true'); $('#pay-missing').hidden = false;
  }
  payDlg.showModal();
  if (AUTO_PAY) renderButtons(idx);
}
function copyText(text, fallbackEl){
  const fallback = () => { if (fallbackEl) { fallbackEl.focus(); if (fallbackEl.select) fallbackEl.select(); } toast('Select the text and copy it.'); };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(() => toast('Copied'), fallback);
  else fallback();
}
$('#copy-code').addEventListener('click', () => copyText($('#pay-code').textContent));
$('#my-orders').addEventListener('click', (e) => {
  const pay = e.target.closest('[data-pay]'); if (pay) return openPay(+pay.dataset.pay);
  const sh = e.target.closest('[data-share]'); if (sh) return openShare(+sh.dataset.share);
});

/* ---------- Share card ---------- */
async function openShare(idx){
  const m = myOrders[idx]; const ci = byId.get(m.country); const c = countries[ci];
  const pos = confirmed.findIndex(o => o.country === m.country && o.lon === m.lon && o.lat === m.lat);
  const number = pos >= 0 ? confirmed.slice(0, pos).reduce((s,o) => s + o.dots, 0) + 1 : totalDots();
  const rank = rankOf(c); const rv = rivalOf(ci);
  let goal = '';
  if (rv && rv.ahead) goal = fmt.format(rv.c.count - c.count + 1) + ' dots to pass ' + flagOf(rv.c.a2) + ' ' + rv.c.name;
  else if (rv) goal = 'Ahead of ' + flagOf(rv.c.a2) + ' ' + rv.c.name + ' by ' + fmt.format(c.count - rv.c.count);
  $('#share-text').value = 'I put my dot on the world map for ' + flagOf(c.a2) + ' ' + c.name + '. We are ' + ordinal(rank) +
    (rv && rv.ahead ? ', ' + fmt.format(rv.c.count - c.count + 1) + ' dots behind ' + flagOf(rv.c.a2) + ' ' + rv.c.name : '') + '. Add yours: ' + location.origin + location.pathname;
  shareDlg.showModal();
  try {
    await Promise.race([Promise.all([
      document.fonts.load('800 120px "Bricolage Grotesque"'), document.fonts.load('500 40px "IBM Plex Mono"'),
      document.fonts.load('60px "Noto Color Emoji"', flagOf(c.a2))]), new Promise(r => setTimeout(r, 1500))]);
  } catch(e) {}
  drawCard(c, ci, m, number, rank, goal);
}
function drawCard(c, ci, m, number, rank, goal){
  const cv = $('#card'), x = cv.getContext('2d'); const w = 1080, h = 1350;
  const ink = '#E8F0F5', mute = '#8FA3B3', pink = '#FF4F8B', amber = '#F2B33D';
  const g = x.createLinearGradient(0,0,0,h); g.addColorStop(0,'#0D1822'); g.addColorStop(1,'#132A3B');
  x.fillStyle = g; x.fillRect(0,0,w,h);
  x.fillStyle = mute; x.font = '600 30px "IBM Plex Sans", sans-serif'; x.fillText('ONE MILLION DOTS', 72, 112);
  x.fillStyle = pink; x.beginPath(); x.arc(w-96, 102, 16, 0, Math.PI*2); x.fill();
  x.fillStyle = ink; x.font = '800 150px "Bricolage Grotesque", sans-serif'; x.fillText('#' + fmt.format(number), 64, 270);
  x.fillStyle = mute; x.font = '400 40px "IBM Plex Sans", sans-serif'; x.fillText('“' + m.name + '” is on the world map', 72, 336);
  const p = d3.geoNaturalEarth1().fitExtent([[60,380],[w-60,840]], landFC); const gp = d3.geoPath(p, x);
  x.beginPath(); gp(landFC); x.fillStyle = '#1F3446'; x.fill();
  x.beginPath(); gp(c.feature); x.fillStyle = 'rgba(255,79,139,.22)'; x.fill();
  for (const d of dots) { const q = p([d.lon,d.lat]); x.fillStyle = d.ci === ci ? pink : 'rgba(95,130,160,.8)'; x.beginPath(); x.arc(q[0], q[1], 2.6, 0, Math.PI*2); x.fill(); }
  const q = p([m.lon, m.lat]);
  x.beginPath(); x.arc(q[0], q[1], 26, 0, Math.PI*2); x.fillStyle = 'rgba(255,79,139,.25)'; x.fill();
  x.beginPath(); x.arc(q[0], q[1], 11, 0, Math.PI*2); x.fillStyle = pink; x.fill(); x.lineWidth = 4; x.strokeStyle = '#fff'; x.stroke();
  x.font = '76px "Noto Color Emoji", "Apple Color Emoji", "Segoe UI Emoji", sans-serif'; x.fillText(flagOf(c.a2), 70, 975);
  x.fillStyle = ink; x.font = '800 72px "Bricolage Grotesque", sans-serif'; x.fillText(c.name, 172, 972);
  x.fillStyle = mute; x.font = '500 38px "IBM Plex Mono", monospace';
  x.fillText((rank ? ordinal(rank) + ' in the world · ' : '') + fmt.format(c.count) + (c.count === 1 ? ' dot' : ' dots'), 72, 1046);
  if (goal) { x.fillStyle = amber; x.font = '600 42px "IBM Plex Sans", "Noto Color Emoji", sans-serif'; x.fillText(goal, 72, 1120); }
  x.fillStyle = ink; x.font = '600 40px "IBM Plex Sans", sans-serif'; x.fillText('Add yours for $1', 72, 1262);
  x.fillStyle = mute; x.font = '400 30px "IBM Plex Sans", sans-serif';
  const host = location.host || 'onemilliondots'; x.fillText(host, w - 72 - x.measureText(host).width, 1262);
}
$('#copy').addEventListener('click', () => copyText($('#share-text').value, $('#share-text')));
$('#save-card').addEventListener('click', () => {
  $('#card').toBlob((blob) => {
    if (!blob) return toast("Couldn't create the image.");
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'my-dot.png';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }, 'image/png');
});

/* ---------- Home country ---------- */
function setHome(i, announce = true){
  homeIdx = i; $('#home-select').value = String(i);
  store.set('md-home', countries[i].id);
  drawBase(); renderTeam(); renderBoard();
  if (announce) toast('Your country: ' + countries[i].name);
}
$('#home-select').addEventListener('change', (e) => setHome(+e.target.value));
$('#team-add').addEventListener('click', () => openBuy(homeIdx, null));
$('#cta').addEventListener('click', () => openBuy(homeIdx, null));
for (const [id, m] of [['#tab-total','total'],['#tab-capita','capita']]) {
  $(id).addEventListener('click', () => {
    mode = m;
    $('#tab-total').setAttribute('aria-selected', String(m === 'total'));
    $('#tab-capita').setAttribute('aria-selected', String(m === 'capita'));
    renderBoard();
  });
}

/* ---------- Sync with the server ---------- */
async function refresh(live){
  try {
    const list = await backend.getDots();
    for (const o of list) applyOrder(o, live);
  } catch (e) { if (!live) toast(e.message); }
  // check my own pending orders
  let changed = false, nowOnMap = false;
  for (const m of myOrders.filter(x => x.status === 'pending').slice(-10)) {
    try {
      const s = await backend.orderStatus(m.code);
      if (s && s !== m.status) { m.status = s; changed = true; if (s === 'confirmed') nowOnMap = true; }
    } catch (e) {}
  }
  if (changed) {
    store.setJSON('md-my-orders', myOrders);
    // dots[] follows confirmed[] order, so re-mark which ones are mine
    const mineSet = new Set(confirmed.filter(isMine).map(o => o.id));
    let k = 0;
    for (const o of confirmed) { for (let j = 0; j < o.dots; j++) dots[k + j].mine = mineSet.has(o.id); k += o.dots; }
    if (nowOnMap) toast('Your dot is on the map.');
  }
  drawBase(); renderAll();
}

/* ---------- Boot ---------- */
async function boot(){
  readTheme();
  let world;
  try { world = await MD.loadWorld(); }
  catch (e) { $('#map-msg').textContent = "The map didn't load. Reload the page to try again."; return; }
  ({countries, byId, byA2, landFC, borders} = world);
  sample = MD.makeSampler(landFC);
  fillCountrySelect($('#home-select')); fillCountrySelect($('#buy-country'));
  // Home: remembered, else the browser's region (ru-KZ → KZ), else Kazakhstan
  let region = null;
  try { const tag = (navigator.languages || [navigator.language]).find(l => /-[A-Za-z]{2}$/.test(l)); if (tag) region = tag.slice(-2).toUpperCase(); } catch(e) {}
  const saved = store.get('md-home');
  homeIdx = saved && byId.has(saved) ? byId.get(saved) : region && byA2.has(region) ? byA2.get(region) : byA2.get('KZ');
  $('#home-select').value = String(homeIdx);
  $('#map-msg').hidden = true;
  new ResizeObserver(() => resize()).observe(mapEl);
  resize();
  await refresh(false);
  setInterval(() => { if (!document.hidden) refresh(true); }, POLL_MS);
  setInterval(renderFeed, 15000);
  const onTheme = () => { readTheme(); drawBase(); };
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', onTheme);
  new MutationObserver(onTheme).observe(document.documentElement, {attributes:true, attributeFilter:['data-theme']});
}
boot();
})();
