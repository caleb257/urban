'use strict';
// ─────────────────────────────────────────────────────────────────────────────────────────────
// Rental / BRRRR underwrite — pure math, NO API calls, NO randomness.
//
// One function (computeRentalView) feeds the desktop Rental tab AND the mobile one through the same
// endpoint, so the two can never disagree. It re-runs on every request from the CURRENT asking price,
// ARV, rehab and rent estimate, so it can't go stale either.
//
// The money story it tells (how CCG actually buys a rental):
//   1. Buy with hard money, rehab it, rent it.
//   2. Refinance into a DSCR loan on the new (after-repair) value and pull the cash back out.
//   3. Whatever the refi doesn't return is the cash left in the deal; if the refi returns everything, it's a full BRRRR.
//
// All terms below are the planning assumptions. Each can be overridden with an env var on the server
// (RENTAL_*), and the tab prints them so a wrong assumption is easy to spot.
// ─────────────────────────────────────────────────────────────────────────────────────────────

const num = (v, d = 0) => {
  const n = typeof v === 'number' ? v : parseFloat(String(v == null ? '' : v).replace(/[$,\s]/g, ''));
  return Number.isFinite(n) ? n : d;
};
const envNum = (k, d) => { const n = parseFloat(process.env[k]); return Number.isFinite(n) ? n : d; };
const r0 = n => Math.round(n);

function terms() {
  return {
    // Acquisition — the same hard-money terms Urban already uses for flips (9.5% interest-only, 2 points)
    hmRate:        envNum('RENTAL_HM_RATE', 9.5),        // % per year, interest-only
    hmPoints:      envNum('RENTAL_HM_POINTS', 2),        // points charged on the loan
    hmLtc:         envNum('RENTAL_HM_LTC', 0.90),        // share of (price + rehab) the lender funds → 10% down
    holdMonths:    envNum('RENTAL_HOLD_MONTHS', 6),      // rehab + lease-up/seasoning until the refi closes
    buyCloseFlat:  envNum('RENTAL_BUY_CLOSE_FLAT', 3000),// title, recording, FL mortgage taxes, lender fees…
    buyClosePct:   envNum('RENTAL_BUY_CLOSE_PCT', 0.01), //   …plus this share of the price
    rehabFactor:   envNum('RENTAL_REHAB_FACTOR', 1.0),   // CCG does full renovations on rentals → 100% of Urban's rehab number
    utilitiesMo:   envNum('RENTAL_UTILITIES_MO', 150),   // utilities while it's vacant during the rehab
    // The cash-out refinance (DSCR loan)
    refiLtv:       envNum('RENTAL_REFI_LTV', 0.75),      // share of the after-repair value the lender will loan
    refiRate:      envNum('RENTAL_REFI_RATE', 7.25),     // % per year (quotes have ranged 7 to 7.5)
    refiYears:     envNum('RENTAL_REFI_YEARS', 30),      // fully amortizing — no interest-only
    refiCostFlat:  envNum('RENTAL_REFI_COST_FLAT', 3500),// appraisal, title, lender fees
    refiCostPct:   envNum('RENTAL_REFI_COST_PCT', 0.015),// origination on the new loan
    minDscr:       envNum('RENTAL_MIN_DSCR', 1.0),       // rent ÷ (payment + taxes + insurance + HOA) the lender needs
    // Operating the rental
    vacancy:       envNum('RENTAL_VACANCY', 0.07),
    pmRate:        envNum('RENTAL_PM', 0.10),            // property management, % of collected rent
    taxRate:       envNum('RENTAL_TAX_RATE', 0.015),     // FL property tax, % of value per year
    insPct:        envNum('RENTAL_INS_PCT', 0.009),      // FL landlord insurance, % of value per year…
    insMinYr:      envNum('RENTAL_INS_MIN', 2400),       //   …never below this
    insMaxYr:      envNum('RENTAL_INS_MAX', 6000),       //   …never above this
    maintMo:       envNum('RENTAL_MAINT_MO', 125),       // per unit
    capexMo:       envNum('RENTAL_CAPEX_MO', 100),       // per unit
  };
}

// Monthly payment on $1 of loan
function pmtFactor(ratePct, years) {
  const r = ratePct / 100 / 12, n = years * 12;
  if (!(r > 0)) return 1 / n;
  return r / (1 - Math.pow(1 + r, -n));
}

// The mechanics, from plain numbers. input = { ask, arv, rehab, rent, rentLow, units, hoaMo }
function compute(input, T) {
  const ask = Math.max(0, num(input.ask));
  const arv = Math.max(0, num(input.arv));
  const rehab = Math.max(0, num(input.rehab)) * T.rehabFactor;
  const units = Math.max(1, Math.round(num(input.units, 1)) || 1);
  const rent = Math.max(0, num(input.rent));
  const hoaMo = Math.max(0, num(input.hoaMo));
  const H = T.holdMonths;
  const pf = pmtFactor(T.refiRate, T.refiYears);

  // Monthly carrying costs that depend on the value, not on what we pay
  const taxesMo = arv * T.taxRate / 12;
  const insYr = Math.min(T.insMaxYr, Math.max(T.insMinYr, arv * T.insPct));
  const insMo = insYr / 12;
  const carryMo = taxesMo + insMo + T.utilitiesMo + hoaMo;
  const carry = carryMo * H;

  // ── Once it's rented (monthly) ──
  const vacancyLoss = rent * T.vacancy;
  const egi = rent - vacancyLoss;
  const pm = egi * T.pmRate;
  const maint = T.maintMo * units;
  const capex = T.capexMo * units;
  const opex = pm + taxesMo + insMo + maint + capex + hoaMo;
  const noi = egi - opex;

  // ── The refinance: how big a loan will the lender and the rent support? ──
  const loanByLtv = arv * T.refiLtv;
  const loanByDscr = rent > 0 ? Math.max(0, (rent / T.minDscr - taxesMo - insMo - hoaMo) / pf) : 0;
  const cap = Math.min(loanByLtv, loanByDscr);                   // the most the lender will lend
  const loanCf = Math.max(0, noi / pf);                          // the most the rent can carry without losing money each month
  const capCf = Math.min(cap, loanCf);

  // ── Getting in: what we pay and when ──
  const k = T.hmPoints / 100 + (T.hmRate / 100) * (H / 12);   // financing cost per $1 borrowed over the hold
  const buy = (price) => {
    const loan = T.hmLtc * (price + rehab);
    const closing = T.buyCloseFlat + T.buyClosePct * price;
    const points = loan * T.hmPoints / 100;
    const interest = loan * (T.hmRate / 100) * (H / 12);
    const allIn = price + rehab + closing + points + interest + carry;       // everything in before the refi's own costs
    return { price, rehab, closing, points, interest, carry, loan, allIn, cashIn: allIn - loan };
  };
  const leftAt = (b, loan) => {
    const costs = loan > 0 ? T.refiCostFlat + T.refiCostPct * loan : 0;
    return { costs, cashBack: loan - b.loan - costs, cashLeft: b.allIn + costs - loan };
  };

  const b = buy(ask);
  // Borrow only what it takes to get every dollar back (that keeps the payment, and so the cash flow, best) —
  // unless the lender's cap is below that, in which case borrow the cap and the rest stays in the deal.
  const need = Math.ceil(((b.allIn + T.refiCostFlat) / (1 - T.refiCostPct)) / 100) * 100;
  const refiLoan = ask > 0 ? (need <= cap ? need : Math.max(0, Math.floor(cap / 100) * 100)) : 0;
  const sizedBy = need <= cap ? 'RETURNS EVERYTHING' : (loanByDscr < loanByLtv ? 'DSCR CAP' : 'LTV CAP');
  const at = leftAt(b, refiLoan);
  const payment = refiLoan * pf;
  const cashFlow = noi - payment;
  const lenderDscr = rent > 0 && refiLoan > 0 ? rent / (payment + taxesMo + insMo + hoaMo) : null;

  // The other way to run it: the biggest refi that still doesn't lose money each month
  const altLoan = ask > 0 ? Math.max(0, Math.floor(capCf / 100) * 100) : 0;
  const atAlt = leftAt(b, altLoan);
  const altPayment = altLoan * pf;

  // The most we can pay and still get every dollar back with no negative months (closed form — it's all linear in price)
  const capR = Math.floor(capCf / 100) * 100;
  const capCosts = capR > 0 ? T.refiCostFlat + T.refiCostPct * capR : 0;
  const maxOfferRaw = capR > 0 ? (capR - rehab * (1 + T.hmLtc * k) - T.buyCloseFlat - carry - capCosts) / (1 + T.buyClosePct + T.hmLtc * k) : 0;
  const maxOffer = maxOfferRaw > 0 ? Math.floor(maxOfferRaw / 500) * 500 : 0;

  return {
    ask, arv, rehab, units, rent, hoaMo, pf,
    monthly: { rent, vacancyLoss, egi, pm, taxes: taxesMo, insurance: insMo, maint, capex, hoa: hoaMo, opex, noi, payment, cashFlow },
    refi: { loanByLtv, loanByDscr, loan: refiLoan, sizedBy, costs: at.costs, payment, lenderDscr },
    buy: b, cashBack: at.cashBack, cashLeft: at.cashLeft,
    alt: { loan: altLoan, payment: altPayment, cashFlow: noi - altPayment, cashLeft: atAlt.cashLeft, cashBack: atAlt.cashBack },
    maxOffer, taxesMo, insMo, carryMo,
  };
}

const EPS = 1;   // dollars — floating-point slack when we say "cash left is zero"

function verdictFor(c, rentOk) {
  if (!rentOk) return { verdict: 'NEED RENT', note: 'No rent estimate for this property yet, so there is nothing to underwrite as a rental.' };
  if (!(c.arv > 0)) return { verdict: 'NEED ARV', note: 'The rental numbers need an ARV, and this property does not have one yet.' };
  if (!(c.ask > 0)) return { verdict: 'NEED ASKING PRICE', note: 'No asking price yet. The max offer below still works.' };
  const $ = n => '$' + Math.abs(r0(n)).toLocaleString('en-US');
  const mo = n => (n < 0 ? '-' : '+') + $(n) + '/mo';
  const cf = c.monthly.cashFlow, left = c.cashLeft, inn = c.buy.cashIn;
  if (c.monthly.noi <= 0) return { verdict: "DOESN'T CASH FLOW", note: 'At this rent the property does not even cover its own taxes, insurance and upkeep, before any loan payment.' };
  if (cf < -EPS) {
    const tail = c.alt.loan > 0 && c.alt.loan < c.refi.loan
      ? ` The biggest refi that still breaks even is about ${$(c.alt.loan)}, and that leaves ${$(Math.max(0, c.alt.cashLeft))} in the deal.` : '';
    return { verdict: "DOESN'T CASH FLOW", note: `A ${$(c.refi.loan)} refi costs more each month than the property nets: ${mo(cf)}.${tail}` };
  }
  if (left <= EPS) {
    const more = c.alt.loan > c.refi.loan + 500 && c.alt.cashLeft < -500
      ? ` You could borrow up to ${$(c.alt.loan)} and still break even, which pulls out ${$(-c.alt.cashLeft)} on top of your money.` : '';
    const sized = c.refi.sizedBy === 'RETURNS EVERYTHING' ? `A ${$(c.refi.loan)} refi gets every dollar back` : 'The refi gets every dollar back';
    return { verdict: 'FULL BRRRR', note: `${sized}, and it cash flows ${mo(cf)}.${cf < 100 ? ' Cash flow is thin.' : ''}${more}` };
  }
  const coc = cf > 0 ? (cf * 12 / left * 100) : null;
  const tail = coc != null ? ` That is ${coc.toFixed(1)}% a year on the money left in.` : '';
  const why = c.refi.sizedBy === 'DSCR CAP' ? ' The rent limits how much a lender will refinance.' : '';
  if (left <= 0.35 * inn) return { verdict: 'STRONG BRRRR', note: `Most of it comes back. ${$(left)} stays in the deal and it cash flows ${mo(cf)}.${tail}${why}` };
  if (left <= 0.60 * inn) return { verdict: 'PARTIAL BRRRR', note: `About half comes back. ${$(left)} stays in the deal and it cash flows ${mo(cf)}.${tail}${why}` };
  return { verdict: 'HOLD ONLY', note: `The refi returns only a small part of what goes in. ${$(left)} stays in the deal and it cash flows ${mo(cf)}.${tail}${why}` };
}

// uw = an underwrite whose deal.askingPrice / financials are already current (the caller recomputes them)
function computeRentalView(uw, deal) {
  const T = terms();
  const rn = (uw && uw.rental) || {};
  const mr = rn.marketRent || {};
  const units = Math.max(1, Math.round(num(mr.unitCount, 1)) || 1);
  let rent = num(mr.estimated);
  if (!(rent > 0)) rent = num(mr.rentPerUnit) * units;
  const rentLow = num(mr.lowEnd) > 0 && num(mr.lowEnd) < rent ? num(mr.lowEnd) : rent * 0.9;
  const arv = num(uw && uw.arv && uw.arv.urbanARV);
  const rehabIn = num(uw && uw.rehab && uw.rehab.urbanEstimate);
  const ask = num(uw && uw.deal && uw.deal.askingPrice) || num(uw && uw.financials && uw.financials.askingPrice);
  const hoaMo = num(deal && deal.hoaFee) || num(rn.expenses && rn.expenses.hoa && rn.expenses.hoa.monthly);

  const c = compute({ ask, arv, rehab: rehabIn, rent, units, hoaMo }, T);
  const rentOk = rent > 0;
  const vd = verdictFor(c, rentOk);
  const ready = rentOk && arv > 0;
  const priced = ready && ask > 0;
  const R = n => (n == null || !Number.isFinite(n)) ? null : r0(n);
  const D2 = n => (n == null || !Number.isFinite(n)) ? null : parseFloat(n.toFixed(2));

  // Same loan, lower rent: what a soft rent market does to the cash flow
  let lowRent = null;
  if (priced && c.refi.loan > 0) {
    const egi = rentLow * (1 - T.vacancy);
    const noiLow = egi - egi * T.pmRate - c.monthly.taxes - c.monthly.insurance - c.monthly.maint - c.monthly.capex - c.monthly.hoa;
    lowRent = { rent: R(rentLow), cashFlow: R(noiLow - c.monthly.payment), dscr: D2(rentLow / (c.monthly.payment + c.monthly.taxes + c.monthly.insurance + c.monthly.hoa)) };
  }

  const flags = [];
  const f = uw && uw.financials || {};
  if (rentOk && arv > 0) {
    const ratio = rent / arv;
    if (ratio < 0.0045) flags.push('Rent looks low for this value. Double-check the estimate.');
    if (ratio > 0.016) flags.push('Rent looks high for this value. Double-check the estimate.');
  }
  if (rentOk && num(mr.hudFMR) > 0 && rent / units > num(mr.hudFMR) * 1.1) flags.push('The rent estimate is above HUD fair-market rent, so a voucher tenant would pay less.');
  if (String(mr.confidence || '').toUpperCase() === 'LOW') flags.push('The rent estimate is low-confidence.');
  if (priced && c.refi.sizedBy === 'DSCR CAP') flags.push(`The rent only supports a refi of about $${r0(c.refi.loan).toLocaleString('en-US')} (lender DSCR ${T.minDscr}), below the ${r0(T.refiLtv * 100)}% LTV amount.`);
  if (arv > 0 && ask > arv * 0.95) flags.push('The asking price is within 5% of the ARV.');

  // The alternative way to run the refi, shown next to the main one
  let alt = null;
  if (priced && c.alt.loan > 0) {
    const more = c.alt.loan > c.refi.loan + 500 && c.alt.cashLeft < -500;
    const less = c.alt.loan < c.refi.loan - 500;
    if (more || less) alt = { kind: more ? 'MORE' : 'LESS', loan: R(c.alt.loan), payment: R(c.alt.payment), cashFlow: R(c.alt.cashFlow),
      cashLeft: R(Math.max(0, c.alt.cashLeft)), extraBack: R(Math.max(0, -c.alt.cashLeft)) };
  }

  return {
    status: vd.verdict.startsWith('NEED') ? vd.verdict : 'OK',
    verdict: vd.verdict, verdictNote: vd.note,
    ask: R(ask), arv: R(arv), rehab: R(c.rehab), units,
    flip: { verdict: uw && uw.verdict || null, score: Number.isFinite(parseInt(uw && uw.score, 10)) ? parseInt(uw.score, 10) : null,
      profitAtAsking: f.netProfitAtAsking != null ? R(f.netProfitAtAsking) : null, mao: f.mao != null ? R(f.mao) : null },
    rent: { monthly: R(rent), perUnit: R(rent / units), low: R(rentLow), source: mr.source || null, confidence: mr.confidence || null, hudFMR: num(mr.hudFMR) > 0 ? R(num(mr.hudFMR)) : null },
    buy: priced ? { price: R(c.buy.price), rehab: R(c.buy.rehab), closing: R(c.buy.closing), points: R(c.buy.points), interest: R(c.buy.interest),
      carry: R(c.buy.carry), allIn: R(c.buy.allIn), hardMoneyLoan: R(c.buy.loan), cashIn: R(c.buy.cashIn) } : null,
    refi: priced ? { arv: R(arv), ltv: T.refiLtv, loan: R(c.refi.loan), sizedBy: c.refi.sizedBy, loanByLtv: R(c.refi.loanByLtv), loanByDscr: R(c.refi.loanByDscr),
      rate: T.refiRate, years: T.refiYears, costs: R(c.refi.costs), payment: R(c.refi.payment) } : null,
    result: priced ? { cashBack: R(c.cashBack), cashLeft: R(Math.max(0, c.cashLeft)), allCashOut: c.cashLeft <= EPS,
      cashOnCash: c.cashLeft > EPS && c.monthly.cashFlow > 0 ? parseFloat((c.monthly.cashFlow * 12 / c.cashLeft * 100).toFixed(1)) : null } : null,
    alt,
    monthly: ready ? { rent: R(c.monthly.rent), vacancy: R(c.monthly.vacancyLoss), egi: R(c.monthly.egi), management: R(c.monthly.pm), taxes: R(c.monthly.taxes),
      insurance: R(c.monthly.insurance), maintenance: R(c.monthly.maint), capex: R(c.monthly.capex), hoa: R(c.monthly.hoa), expenses: R(c.monthly.opex),
      noi: R(c.monthly.noi), payment: priced ? R(c.monthly.payment) : null, cashFlow: priced ? R(c.monthly.cashFlow) : null } : null,
    metrics: ready ? { dscr: priced ? D2(c.refi.lenderDscr) : null,
      capRate: parseFloat((c.monthly.noi * 12 / arv * 100).toFixed(1)), rentToValue: parseFloat((rent / arv * 100).toFixed(2)),
      annualCashFlow: priced ? R(c.monthly.cashFlow * 12) : null } : null,
    maxOffer: ready ? { fullCashOut: c.maxOffer, gapVsAsk: ask > 0 ? R(ask - c.maxOffer) : null } : null,
    lowRent,
    flags,
    assumptions: {
      vacancyPct: r0(T.vacancy * 100), pmPct: r0(T.pmRate * 100),
      hardMoney: `${T.hmRate}% interest-only, ${T.hmPoints} points, lender funds ${r0(T.hmLtc * 100)}% of price plus rehab`,
      hold: `${T.holdMonths} months to rehab, rent and refinance`,
      refi: `Cash-out DSCR refi, up to ${r0(T.refiLtv * 100)}% of ARV, ${T.refiRate}%, ${T.refiYears}-year amortizing, about ${(T.refiCostPct * 100).toFixed(1)}% plus $${r0(T.refiCostFlat).toLocaleString('en-US')} in costs`,
      operating: `${r0(T.vacancy * 100)}% vacancy, ${r0(T.pmRate * 100)}% management, taxes ${(T.taxRate * 100).toFixed(1)}% of ARV, insurance about ${(T.insPct * 100).toFixed(1)}% of ARV (min $${r0(T.insMinYr).toLocaleString('en-US')} a year), $${T.maintMo} maintenance and $${T.capexMo} capex a month`,
      rehab: T.rehabFactor === 1 ? 'Full renovation (100% of the rehab estimate)' : `${r0(T.rehabFactor * 100)}% of the rehab estimate`,
    },
  };
}

module.exports = { computeRentalView, compute, terms, pmtFactor, verdictFor };
