/* Rental tab — shared by the desktop page and the mobile page.
 *
 * Every number comes from ONE place: GET /api/rental/:uid (server/rental.js). This file only lays it out, so
 * desktop and mobile show exactly the same thing. No math happens here.
 */
(function () {
  'use strict';
  if (window.UrbanRental) return;

  var CSS = [
    '.ur-wrap{font-family:inherit;color:var(--text,#e8e8f0);padding:2px 0 24px;line-height:1.45}',
    '.ur-addr{font-size:11px;letter-spacing:.6px;text-transform:uppercase;color:var(--muted,#666680);margin:0 0 8px;font-weight:700}',
    '.ur-banner{display:flex;gap:12px;align-items:flex-start;border:1px solid var(--border2,#2e2e3e);border-radius:10px;padding:12px 14px;margin-bottom:12px}',
    '.ur-banner .ico{font-size:22px;line-height:1.1}',
    '.ur-banner .vl{font-size:13px;font-weight:800;letter-spacing:.8px}',
    '.ur-banner .vn{font-size:12.5px;opacity:.85;margin-top:3px}',
    '.ur-banner.good{background:rgba(68,204,136,.10);border-color:rgba(68,204,136,.40)}.ur-banner.good .vl{color:var(--buy,#44cc88)}',
    '.ur-banner.mid{background:rgba(240,160,48,.09);border-color:rgba(240,160,48,.38)}.ur-banner.mid .vl{color:var(--review,#f0a030)}',
    '.ur-banner.bad{background:rgba(255,68,68,.08);border-color:rgba(255,68,68,.35)}.ur-banner.bad .vl{color:var(--hot,#ff4444)}',
    '.ur-banner.neutral .vl{color:var(--muted,#8a8aa0)}',
    '.ur-ctx{font-size:11.5px;color:var(--muted,#666680);margin:-4px 0 12px}',
    '.ur-tiles{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-bottom:12px}',
    '@media(min-width:720px){.ur-tiles{grid-template-columns:repeat(4,minmax(0,1fr))}}',
    '.ur-tile{background:var(--bg3,#18181f);border:1px solid var(--border,#22222e);border-radius:9px;padding:10px 12px;min-width:0}',
    '.ur-tile .tl{font-size:10px;letter-spacing:.6px;text-transform:uppercase;color:var(--muted,#666680);font-weight:700}',
    '.ur-tile .tv{font-size:20px;font-weight:800;margin-top:3px;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}',
    '.ur-tile .ts{font-size:10.5px;color:var(--muted,#666680);margin-top:2px}',
    '.ur-card{background:var(--bg3,#18181f);border:1px solid var(--border,#22222e);border-radius:10px;padding:12px 14px;margin-bottom:12px}',
    '.ur-ct{font-size:10.5px;letter-spacing:.7px;text-transform:uppercase;color:var(--muted,#666680);font-weight:700;margin-bottom:6px}',
    '.ur-row{display:flex;justify-content:space-between;align-items:baseline;gap:12px;padding:5px 0;border-bottom:1px solid rgba(255,255,255,.04);font-size:13px}',
    '.ur-row:last-child{border-bottom:none}',
    '.ur-row .ur-l{color:var(--muted,#9a9ab0);min-width:0}',
    '.ur-row .ur-l small{display:block;font-size:10.5px;opacity:.75;margin-top:1px}',
    '.ur-row .ur-v{font-weight:700;font-variant-numeric:tabular-nums;white-space:nowrap;text-align:right}',
    '.ur-row.strong .ur-l{color:var(--text,#e8e8f0);font-weight:700}',
    '.ur-row.strong{border-top:1px solid var(--border2,#2e2e3e)}',
    '.ur-v.g{color:var(--buy,#44cc88)}.ur-v.y{color:var(--review,#f0a030)}.ur-v.r{color:var(--hot,#ff4444)}.ur-v.m{color:var(--muted,#9a9ab0)}',
    '.ur-big{font-size:22px;font-weight:800;font-variant-numeric:tabular-nums}',
    '.ur-p{font-size:12.5px;margin:6px 0 0;color:var(--text,#e8e8f0);opacity:.9}',
    '.ur-flag{font-size:12px;padding:6px 10px;border-radius:7px;background:rgba(240,160,48,.08);border:1px solid rgba(240,160,48,.25);margin-bottom:6px}',
    '.ur-fine{font-size:10.5px;color:var(--muted,#666680);line-height:1.5}',
    '.ur-fine b{color:var(--muted,#9a9ab0)}',
    '.ur-empty{padding:34px 18px;text-align:center;color:var(--muted,#666680);font-size:13px}'
  ].join('');

  function ensureStyle() {
    if (document.getElementById('ur-style')) return;
    var st = document.createElement('style');
    st.id = 'ur-style';
    st.textContent = CSS;
    (document.head || document.documentElement).appendChild(st);
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }
  function num(n) { return n != null && isFinite(n); }
  function money(n) { return num(n) ? (n < 0 ? '\u2212$' : '$') + Math.round(Math.abs(n)).toLocaleString('en-US') : '\u2014'; }
  function signed(n) { return num(n) ? (n < 0 ? '\u2212$' : '+$') + Math.round(Math.abs(n)).toLocaleString('en-US') : '\u2014'; }
  function row(label, value, tone, sub, cls) {
    return '<div class="ur-row' + (cls ? ' ' + cls : '') + '"><span class="ur-l">' + label + (sub ? '<small>' + sub + '</small>' : '') +
      '</span><span class="ur-v' + (tone ? ' ' + tone : '') + '">' + value + '</span></div>';
  }
  function card(title, body) { return '<div class="ur-card"><div class="ur-ct">' + title + '</div>' + body + '</div>'; }
  function tile(label, value, sub, tone) {
    return '<div class="ur-tile"><div class="tl">' + label + '</div><div class="tv' + (tone ? ' ur-v ' + tone : '') + '" style="font-size:20px">' + value + '</div>' +
      (sub ? '<div class="ts">' + sub + '</div>' : '') + '</div>';
  }

  var TONE = { 'FULL BRRRR': 'good', 'STRONG BRRRR': 'good', 'PARTIAL BRRRR': 'mid', 'HOLD ONLY': 'mid', "DOESN'T CASH FLOW": 'bad' };
  var ICON = { 'FULL BRRRR': '\u267B\uFE0F', 'STRONG BRRRR': '\u267B\uFE0F', 'PARTIAL BRRRR': '\uD83E\uDD14', 'HOLD ONLY': '\uD83C\uDFE0', "DOESN'T CASH FLOW": '\u26D4' };

  // rv = the JSON from /api/rental/:uid
  function html(rv, opts) {
    opts = opts || {};
    ensureStyle();
    if (!rv || rv.error) return '<div class="ur-wrap"><div class="ur-empty">' + esc(rv && rv.error ? rv.error : 'No rental numbers yet.') + '</div></div>';
    var out = '<div class="ur-wrap">';
    if (opts.address) out += '<div class="ur-addr">' + esc(opts.address) + '</div>';

    var tone = TONE[rv.verdict] || 'neutral';
    out += '<div class="ur-banner ' + tone + '"><div class="ico">' + (ICON[rv.verdict] || '\uD83D\uDCCA') + '</div><div><div class="vl">' + esc(rv.verdict) + '</div><div class="vn">' + esc(rv.verdictNote) + '</div></div></div>';

    var fl = rv.flip || {};
    if (fl.verdict) {
      out += '<div class="ur-ctx">As a flip: ' + esc(fl.verdict) + (fl.score != null ? ' ' + fl.score + '/10' : '') +
        (fl.profitAtAsking != null ? ', profit at the ask ' + signed(fl.profitAtAsking) : '') + '</div>';
    }

    var m = rv.monthly, mt = rv.metrics, rs = rv.result, rf = rv.refi, by = rv.buy, a = rv.assumptions || {};

    if (m && by && rf && rs && mt) {
      var cfTone = m.cashFlow >= 100 ? 'g' : m.cashFlow >= 0 ? 'y' : 'r';
      var dTone = mt.dscr == null ? 'm' : mt.dscr >= 1.25 ? 'g' : mt.dscr >= 1.0 ? 'y' : 'r';
      out += '<div class="ur-tiles">' +
        tile('Rent', money(rv.rent.monthly) + '<span style="font-size:12px;font-weight:600;opacity:.7">/mo</span>', rv.units > 1 ? money(rv.rent.perUnit) + ' \u00D7 ' + rv.units + ' units' : 'estimate', '') +
        tile('Cash flow', signed(m.cashFlow) + '<span style="font-size:12px;font-weight:600;opacity:.7">/mo</span>', 'after the refi payment', cfTone) +
        tile('Cash left in deal', rs.allCashOut ? '$0' : money(rs.cashLeft), rs.allCashOut ? 'every dollar back' : 'of ' + money(by.cashIn) + ' put in', rs.allCashOut ? 'g' : rs.cashLeft <= 0.35 * by.cashIn ? 'g' : rs.cashLeft <= 0.6 * by.cashIn ? 'y' : 'r') +
        tile('DSCR', mt.dscr != null ? mt.dscr.toFixed(2) + 'x' : '\u2014', 'rent \u00F7 payment, taxes, insurance', dTone) + '</div>';

      // ── how the money moves ──
      var costsToRefi = (by.closing || 0) + (by.points || 0) + (by.interest || 0) + (by.carry || 0);
      var sizeNote = rf.sizedBy === 'RETURNS EVERYTHING'
        ? 'only as much as it takes to get every dollar back (' + Math.round(rf.ltv * 100) + '% of ARV would allow ' + money(rf.loanByLtv) + ')'
        : rf.sizedBy === 'DSCR CAP' ? 'the most the rent supports with a lender'
          : Math.round(rf.ltv * 100) + '% of the ' + money(rf.arv) + ' ARV, the most a lender will do';
      var left = rs.allCashOut ? row('Cash left in the deal', '$0 \u2014 all cash out', 'g', null, 'strong') : row('Cash left in the deal', money(rs.cashLeft), rs.cashLeft <= 0.35 * by.cashIn ? 'g' : rs.cashLeft <= 0.6 * by.cashIn ? 'y' : 'r', null, 'strong');
      out += card('How the money moves',
        row('Buy at', money(by.price)) +
        row('Rehab', money(by.rehab), '', a.rehab ? esc(a.rehab) : '') +
        row('Closing, points, interest and carry', money(costsToRefi), '', 'closing ' + money(by.closing) + ' \u00B7 points ' + money(by.points) + ' \u00B7 interest ' + money(by.interest) + ' \u00B7 carry ' + money(by.carry)) +
        row('Total in before the refi', money(by.allIn), '', null, 'strong') +
        row('Hard money covers', '\u2212' + money(by.hardMoneyLoan), 'm', a.hardMoney ? esc(a.hardMoney) : '') +
        row('Cash you put in', money(by.cashIn), '', null, 'strong') +
        row('Refi loan', money(rf.loan), '', esc(sizeNote) + ' \u00B7 ' + rf.rate + '%, ' + rf.years + '-year') +
        row('Refi costs', '\u2212' + money(rf.costs), 'm') +
        row('Pays off the hard money', '\u2212' + money(by.hardMoneyLoan), 'm') +
        row(rs.cashBack >= 0 ? 'Cash back to you' : 'Cash you bring to the refi', money(Math.abs(rs.cashBack)), rs.cashBack >= 0 ? 'g' : 'r', null, 'strong') +
        left);

      // ── offer + the other way to run the refi ──
      var mo = rv.maxOffer;
      var body = '';
      if (mo && mo.fullCashOut > 0) {
        body += '<div class="ur-big">' + money(mo.fullCashOut) + '</div>' +
          '<div class="ur-p">The most to pay and still get every dollar back at the refi with no negative months.' +
          (mo.gapVsAsk != null ? (mo.gapVsAsk > 0 ? ' The ask is ' + money(mo.gapVsAsk) + ' above that.' : ' The ask is ' + money(-mo.gapVsAsk) + ' under it.') : '') + '</div>';
      } else {
        body += '<div class="ur-p">No price gets every dollar back with this rent and rehab.</div>';
      }
      if (fl.mao != null && fl.mao > 0) body += '<div class="ur-p" style="opacity:.7">For comparison, the flip max offer (70% rule) is ' + money(fl.mao) + '.</div>';
      out += card('Max offer as a rental', body);

      if (rv.alt) {
        var al = rv.alt;
        out += card(al.kind === 'MORE' ? 'Or borrow more' : 'A smaller refi that breaks even',
          al.kind === 'MORE'
            ? '<div class="ur-p" style="margin-top:0">A <b>' + money(al.loan) + '</b> refi still breaks even (' + signed(al.cashFlow) + '/mo) and pulls out <b>' + money(al.extraBack) + '</b> beyond the money you put in.</div>'
            : '<div class="ur-p" style="margin-top:0">A <b>' + money(al.loan) + '</b> refi cash flows ' + signed(al.cashFlow) + '/mo but leaves <b>' + money(al.cashLeft) + '</b> in the deal.</div>');
      }
    } else if (rv.maxOffer && rv.maxOffer.fullCashOut > 0) {
      out += card('Max offer as a rental', '<div class="ur-big">' + money(rv.maxOffer.fullCashOut) + '</div><div class="ur-p">The most to pay and still get every dollar back at the refi with no negative months.</div>');
    }

    // ── monthly ──
    if (m) {
      var pctV = a.vacancyPct != null ? ' (' + a.vacancyPct + '%)' : '';
      var pctM = a.pmPct != null ? ' (' + a.pmPct + '%)' : '';
      var mrows = row('Rent', money(m.rent)) + row('Vacancy' + pctV, '\u2212' + money(m.vacancy), 'm') + row('Management' + pctM, '\u2212' + money(m.management), 'm') +
        row('Taxes', '\u2212' + money(m.taxes), 'm') + row('Insurance', '\u2212' + money(m.insurance), 'm') +
        row('Maintenance', '\u2212' + money(m.maintenance), 'm') + row('Capex reserve', '\u2212' + money(m.capex), 'm') +
        (m.hoa > 0 ? row('HOA', '\u2212' + money(m.hoa), 'm') : '') +
        row('Net operating income', money(m.noi), m.noi >= 0 ? '' : 'r', null, 'strong');
      if (m.payment != null) {
        mrows += row('Refi payment (principal and interest)', '\u2212' + money(m.payment), 'm') +
          row('Cash flow', signed(m.cashFlow) + '/mo', m.cashFlow >= 100 ? 'g' : m.cashFlow >= 0 ? 'y' : 'r', null, 'strong');
      }
      if (mt) {
        mrows += row('Cap rate', mt.capRate + '%', 'm') + row('Rent as a share of value', mt.rentToValue + '% a month', 'm');
        if (rs && rs.cashOnCash != null) mrows += row('Cash-on-cash on what is left in', rs.cashOnCash + '%', 'g');
        if (rv.lowRent) mrows += row('If rent is only ' + money(rv.lowRent.rent), signed(rv.lowRent.cashFlow) + '/mo' + (rv.lowRent.dscr != null ? ' \u00B7 DSCR ' + rv.lowRent.dscr.toFixed(2) : ''), rv.lowRent.cashFlow >= 0 ? 'y' : 'r');
      }
      out += card('Monthly once it is rented', mrows);
    }

    // ── rent basis + flags ──
    if (rv.rent && rv.rent.monthly) {
      var rb = [];
      if (rv.rent.source) rb.push(esc(rv.rent.source));
      if (rv.rent.confidence) rb.push(esc(rv.rent.confidence) + ' confidence');
      if (rv.rent.hudFMR) rb.push('HUD fair-market rent ' + money(rv.rent.hudFMR) + ' a unit');
      out += '<div class="ur-fine" style="margin-bottom:10px"><b>Rent:</b> ' + money(rv.rent.monthly) + ' a month is Urban\u2019s estimate' + (rb.length ? ' (' + rb.join(' \u00B7 ') + ')' : '') + '. Check it against local listings before you lean on it.</div>';
    }
    (rv.flags || []).forEach(function (f) { out += '<div class="ur-flag">\u26A0\uFE0F ' + esc(f) + '</div>'; });

    out += '<div class="ur-fine" style="margin-top:12px"><b>Assumptions.</b> Hard money: ' + esc(a.hardMoney || '') + '. Hold: ' + esc(a.hold || '') +
      '. Refi: ' + esc(a.refi || '') + '. Operating: ' + esc(a.operating || '') + '. Rehab: ' + esc(a.rehab || '') + '.</div>';
    return out + '</div>';
  }

  window.UrbanRental = { html: html, ensureStyle: ensureStyle };

  // ─────────────────────────────────────────────────────────────────────────────────────
  // Desktop only: put the numbers into the existing "Rental" tab. The mobile page calls UrbanRental.html itself.
  // The old client-side calculator markup is moved into a hidden holder (not deleted) so the old code that fills
  // it keeps running without errors; nothing from it is shown.
  // ─────────────────────────────────────────────────────────────────────────────────────
  function desktop() {
    var host = document.getElementById('t-rental');
    if (!host || typeof window.renderUW !== 'function' || host.getAttribute('data-ur')) return false;
    host.setAttribute('data-ur', '1');
    ensureStyle();

    var legacy = document.createElement('div');
    legacy.id = 'ur-legacy';
    legacy.style.display = 'none';
    while (host.firstChild) legacy.appendChild(host.firstChild);
    var root = document.createElement('div');
    root.id = 'ur-root';
    host.appendChild(root);
    host.appendChild(legacy);

    var shownUid = null, token = 0;
    function curUid() {
      var d = (typeof curDeal !== 'undefined') ? curDeal : null;   // eslint-disable-line no-undef
      return d ? (d.uid || (d.address + '-' + d.dateReceived)) : null;
    }
    function address() { var d = (typeof curDeal !== 'undefined') ? curDeal : null; return d ? d.address : ''; }   // eslint-disable-line no-undef
    function msg(t) { root.innerHTML = '<div class="ur-wrap"><div class="ur-empty">' + esc(t) + '</div></div>'; }
    function load() {
      var uid = curUid();
      if (!uid) { shownUid = null; msg('Pick a deal to see its rental numbers.'); return; }
      shownUid = uid;
      var mine = ++token;
      var tok = (typeof TOKEN !== 'undefined') ? TOKEN : '';   // eslint-disable-line no-undef
      fetch('/api/rental/' + encodeURIComponent(uid), { headers: { 'x-urban-token': tok } })
        .then(function (r) { return r.json().then(function (j) { return r.ok ? j : { error: r.status === 404 ? 'Rental numbers show up once this deal is underwritten.' : 'Could not load the rental numbers.' }; }); })
        .then(function (rv) { if (mine === token && shownUid === curUid()) root.innerHTML = html(rv, { address: address() }); })
        .catch(function () { if (mine === token) msg('Could not load the rental numbers.'); });
    }
    msg('Loading rental numbers\u2026');

    var oSelect = window.selectDeal, oRender = window.renderUW, oPending = window.showPending;
    if (typeof oSelect === 'function') window.selectDeal = function () {
      try { token++; shownUid = null; msg('Loading rental numbers\u2026'); } catch (e) { /* never break the page */ }
      return oSelect.apply(this, arguments);
    };
    window.renderUW = function () {
      var res = oRender.apply(this, arguments);
      try { load(); } catch (e) { /* never break the page */ }
      return res;
    };
    if (typeof oPending === 'function') window.showPending = function () {
      var res = oPending.apply(this, arguments);
      try { token++; shownUid = null; msg('Rental numbers show up once this deal is underwritten.'); } catch (e) { /* never break the page */ }
      return res;
    };
    return true;
  }

  function boot() {
    var tries = 0;
    var t = setInterval(function () {
      tries++;
      var done = false;
      try { done = desktop(); } catch (e) { done = true; try { console.warn('rental tab mount failed', e); } catch (_) { /* nothing */ } }
      if (done || tries > 100 || (document.getElementById('t-rental') == null && tries > 6)) clearInterval(t);
    }, 150);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
