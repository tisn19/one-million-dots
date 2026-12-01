/* One Million Dots — order confirmation */
(() => {
'use strict';
const {META, $, fmt, money, flagOf, esc, toast} = MD;
const backend = MD.createBackend();
const byId = new Map(META.map(m => [m[1], m]));
let status = 'pending', rows = [], timer = 0;

if (backend.mode === 'test') $('#test-notice').hidden = false;

const countryLabel = (id) => { const m = byId.get(id); return m ? '<span class="flag">' + flagOf(m[0]) + '</span> ' + esc(m[2]) : 'Country ' + esc(id); };
const when = (t) => new Date(t).toLocaleString(undefined, {month:'short', day:'numeric', hour:'2-digit', minute:'2-digit'});

async function showPanel(){
  const s = await backend.session();
  $('#login').hidden = true;
  $('#who-row').hidden = backend.mode === 'test';
  $('#who').textContent = s ? s.email : '';
  if (!(await backend.isAdmin().catch(() => false))) {
    $('#panel').hidden = true;
    toast("This account can't confirm orders. Add it to the admins table in Supabase.");
    return;
  }
  $('#panel').hidden = false;
  await load();
  clearInterval(timer); timer = setInterval(() => { if (!document.hidden) load(); }, 20000);
}

async function load(){
  try {
    const [p, c] = await Promise.all([backend.listOrders('pending'), backend.listOrders('confirmed')]);
    const sum = (list) => list.reduce((s,o) => s + Number(o.amount_usd), 0);
    $('#st-pending').textContent = fmt.format(p.length); $('#st-pending-sum').textContent = money(sum(p));
    $('#st-confirmed').textContent = fmt.format(c.length); $('#st-confirmed-sum').textContent = money(sum(c));
    $('#st-dots').textContent = fmt.format(c.reduce((s,o) => s + o.dots, 0));
    rows = status === 'pending' ? p : status === 'confirmed' ? c : await backend.listOrders('rejected');
    render();
  } catch (e) { toast(e.message); }
}

function render(){
  const q = $('#search').value.trim().toLowerCase();
  const list = q ? rows.filter(o => o.code.toLowerCase().includes(q) || o.name.toLowerCase().includes(q)) : rows;
  const btn = (id, to, label, primary) => '<button class="btn sm' + (primary ? ' primary' : '') + '" type="button" data-id="' + esc(id) + '" data-to="' + to + '">' + label + '</button>';
  $('#rows').innerHTML = list.map(o => '<tr>' +
    '<td>' + esc(when(o.created_at)) + '</td>' +
    '<td><span class="code">' + esc(o.code) + '</span></td>' +
    '<td class="num">' + money(o.amount_usd) + '</td>' +
    '<td class="num">' + o.dots + '</td>' +
    '<td>' + countryLabel(o.country) + '</td>' +
    '<td class="name"></td>' +
    '<td>' + (o.paypal_capture_id ? '<span class="code">' + esc(o.paypal_capture_id) + '</span>' : (o.paypal_order_id ? '<span class="muted">started, not paid</span>' : '<span class="muted">by link</span>')) + '</td>' +
    '<td><div class="actions">' +
      (status === 'pending' ? btn(o.id, 'confirmed', 'Confirm', true) + btn(o.id, 'rejected', 'Reject')
        : status === 'confirmed' ? btn(o.id, 'rejected', 'Reject') + btn(o.id, 'pending', 'Back to waiting')
        : btn(o.id, 'pending', 'Back to waiting')) +
    '</div></td></tr>').join('');
  // names are visitors' text: set as text, never markup
  [...$('#rows').querySelectorAll('td.name')].forEach((td, i) => { td.textContent = list[i].name; });
  $('#empty').hidden = list.length > 0;
}

$('#rows').addEventListener('click', async (e) => {
  const b = e.target.closest('button[data-id]'); if (!b) return;
  b.disabled = true;
  try {
    await backend.decide(b.dataset.id, b.dataset.to);
    toast(b.dataset.to === 'confirmed' ? 'Confirmed. The dot is on the map.' : b.dataset.to === 'rejected' ? 'Rejected. Remember to refund in PayPal.' : 'Moved back to waiting.');
    await load();
  } catch (ex) { toast(ex.message); b.disabled = false; }
});
document.querySelectorAll('[data-status]').forEach(t => t.addEventListener('click', () => {
  status = t.dataset.status;
  document.querySelectorAll('[data-status]').forEach(x => x.setAttribute('aria-selected', String(x === t)));
  load();
}));
$('#search').addEventListener('input', render);

$('#login').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = $('#login-btn'); btn.disabled = true; $('#login-err').textContent = '';
  try { await backend.signIn($('#email').value.trim(), $('#password').value); $('#password').value = ''; await showPanel(); }
  catch (ex) { $('#login-err').textContent = ex.message; }
  finally { btn.disabled = false; }
});
$('#logout').addEventListener('click', async () => {
  await backend.signOut(); clearInterval(timer);
  $('#panel').hidden = true; $('#who-row').hidden = true; $('#login').hidden = false;
});

(async () => {
  if (backend.mode === 'test' || await backend.session()) showPanel();
  else $('#login').hidden = false;
})();
})();
