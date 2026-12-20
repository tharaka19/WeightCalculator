/* Weight Calculator – all data is kept in memory (no backend, no storage). */
'use strict';

/* ---------- State ---------- */
let customers = [];          // [{ id, name, price, weights: [{ id, value }] }]
let uid = 0;                 // counter for unique internal IDs
const newId = () => `id${++uid}`;

/* ---------- DOM references ---------- */
const $ = (id) => document.getElementById(id);
const listEl = $('customerList');
const summaryEl = $('summaryList');
const previewEl = $('previewBox');
const messageEl = $('message');

/* ---------- Helpers ---------- */
const pad = (n) => String(n).padStart(2, '0');
const escapeHtml = (s) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtWeight = (n) => `${n.toLocaleString('en-US', { maximumFractionDigits: 3 })} KG`;
const fmtMoney = (n) => `Rs. ${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Parse an input string; returns NaN when empty/invalid/negative. */
function parseValue(v) {
  if (v === '' || v === null || v === undefined) return NaN;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : NaN;
}
const numOrZero = (v) => { const n = parseValue(v); return Number.isNaN(n) ? 0 : n; };

/** Round to cents to avoid floating point drift. */
const roundMoney = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

function customerName(c, i) { return c.name.trim() || `Customer ${pad(i + 1)}`; }

/** Totals for one customer. */
function calc(c) {
  // Sum in thousandths of a kg to keep decimal addition exact
  const grams = c.weights.reduce((s, w) => s + Math.round(numOrZero(w.value) * 1000), 0);
  const totalWeight = grams / 1000;
  const amount = roundMoney(totalWeight * numOrZero(c.price));
  return { totalWeight, amount };
}

function grandTotals() {
  let weight = 0, amount = 0;
  customers.forEach((c) => { const t = calc(c); weight += t.totalWeight; amount += t.amount; });
  return { weight: Math.round(weight * 1000) / 1000, amount: roundMoney(amount) };
}

/** Validation messages for one customer. */
function validate(c) {
  const errs = [];
  if (!c.name.trim()) errs.push('Customer name is required.');
  if (c.weights.length === 0) errs.push('Add at least one bill weight.');
  c.weights.forEach((w, i) => {
    if (w.value === '') errs.push(`Bill ${pad(i + 1)}: enter a weight.`);
    else if (Number.isNaN(parseValue(w.value))) errs.push(`Bill ${pad(i + 1)}: weight must be a number of 0 or more.`);
  });
  if (c.price === '') errs.push('Price per KG is required.');
  else if (Number.isNaN(parseValue(c.price))) errs.push('Price per KG must be a number of 0 or more.');
  return errs;
}

/* ---------- Customer actions ---------- */
function addCustomer() {
  customers.push({ id: newId(), name: `Customer ${pad(customers.length + 1)}`, price: '', weights: [{ id: newId(), value: '' }] });
  renderCustomers();
  const cards = listEl.querySelectorAll('.card');
  const last = cards[cards.length - 1];
  if (last) { last.scrollIntoView({ behavior: 'smooth', block: 'center' }); last.querySelector('[data-field="weight"]').focus(); }
}

function addWeight(cid) {
  const c = customers.find((x) => x.id === cid);
  if (!c) return;
  const w = { id: newId(), value: '' };
  c.weights.push(w);
  renderCustomers();
  const input = listEl.querySelector(`[data-wid="${w.id}"]`);
  if (input) input.focus();
}

function removeWeight(cid, wid) {
  const c = customers.find((x) => x.id === cid);
  if (!c) return;
  c.weights = c.weights.filter((w) => w.id !== wid);
  renderCustomers();
}

function removeCustomer(cid) {
  const c = customers.find((x) => x.id === cid);
  if (!c) return;
  if (!confirm(`Remove "${c.name.trim() || 'this customer'}" and all their weights?`)) return;
  customers = customers.filter((x) => x.id !== cid);
  renderCustomers();
}

/* ---------- Rendering ---------- */
/** Rebuild the customer cards (only on structural changes so typing keeps focus). */
function renderCustomers() {
  if (customers.length === 0) {
    listEl.innerHTML = '<div class="empty">No customers yet. Click “Add Customer” to begin.</div>';
  } else {
    listEl.innerHTML = customers.map((c) => `
      <article class="card" data-id="${c.id}">
        <div class="card-head">
          <input type="text" data-field="name" value="${escapeHtml(c.name)}" placeholder="Customer name" aria-label="Customer name">
          <button class="btn danger small" data-action="remove-customer" title="Remove customer">Remove</button>
        </div>
        ${c.weights.map((w, i) => `
          <div class="weight-row">
            <span class="bill">Bill ${pad(i + 1)}</span>
            <input type="number" min="0" step="any" inputmode="decimal" data-field="weight" data-wid="${w.id}" value="${escapeHtml(String(w.value))}" placeholder="0.00" aria-label="Bill ${pad(i + 1)} weight">
            <span class="unit">kg</span>
            <button class="btn danger small" data-action="remove-weight" data-wid="${w.id}" title="Remove weight">✕</button>
          </div>`).join('')}
        <button class="btn small" data-action="add-weight">+ Add Weight</button>
        <label class="lbl">Price per KG (Rs.)</label>
        <input type="number" min="0" step="any" inputmode="decimal" data-field="price" value="${escapeHtml(String(c.price))}" placeholder="0.00" aria-label="Price per KG">
        <div class="card-total">
          <div><span>Total Weight</span><strong data-out="weight"></strong></div>
          <div><span>Total Amount</span><strong class="amount" data-out="amount"></strong></div>
        </div>
        <div class="errors" data-out="errors"></div>
      </article>`).join('');
  }
  refresh();
}

/** Update totals, summary, preview and validation without touching inputs. */
function refresh() {
  customers.forEach((c) => {
    const card = listEl.querySelector(`.card[data-id="${c.id}"]`);
    if (!card) return;
    const t = calc(c);
    card.querySelector('[data-out="weight"]').textContent = fmtWeight(t.totalWeight);
    card.querySelector('[data-out="amount"]').textContent = fmtMoney(t.amount);
    // Show validation only for fields the user has touched or left invalid/empty
    const errs = validate(c);
    card.querySelector('[data-out="errors"]').innerHTML = errs.map((e) => `<p>${escapeHtml(e)}</p>`).join('');
    card.querySelectorAll('input[data-field]').forEach((inp) => {
      let bad = false;
      if (inp.dataset.field === 'name') bad = !c.name.trim();
      else if (inp.dataset.field === 'price') bad = Number.isNaN(parseValue(c.price));
      else { const w = c.weights.find((x) => x.id === inp.dataset.wid); bad = !w || Number.isNaN(parseValue(w.value)); }
      inp.classList.toggle('invalid', bad);
    });
  });
  renderSummary();
  renderPreview();
}

/* ---------- Initial balance (starting capital - never counted as income/profit) ---------- */
let initialBalance = '0';
const initialEl = $('initialBalance');
const fmtSigned = (n) => (n < 0 ? '- ' : '') + fmtMoney(Math.abs(n));
function validateInitial() {
  return initialBalance !== '' && Number.isNaN(parseValue(initialBalance))
    ? ['Initial balance must be a number of 0 or more.'] : [];
}

/* ---------- Expenses (added dynamically, like customers) ---------- */
let expenseItems = [];       // [{ id, name, amount }]
const expenseListEl = $('expenseList');

function addExpense() {
  expenseItems.push({ id: newId(), name: '', amount: '0' });   // amount defaults to zero
  renderExpenses();
  const rows = expenseListEl.querySelectorAll('.expense-item');
  const last = rows[rows.length - 1];
  if (last) { last.scrollIntoView({ behavior: 'smooth', block: 'center' }); last.querySelector('[data-field="ename"]').focus(); }
}

function removeExpense(id) {
  expenseItems = expenseItems.filter((x) => x.id !== id);
  renderExpenses();
}

/** Rebuild expense cards (only on add/remove so typing keeps focus). */
function renderExpenses() {
  expenseListEl.innerHTML = expenseItems.length === 0
    ? '<div class="empty">No expenses yet. Click “Add Expense” to add one (e.g. Diesel, Driver Salary).</div>'
    : expenseItems.map((x) => `
      <article class="card expense-item" data-eid="${x.id}">
        <div class="card-head">
          <input type="text" data-field="ename" value="${escapeHtml(x.name)}" placeholder="Expense name" aria-label="Expense name">
          <button class="btn danger small" data-action="remove-expense" title="Remove expense">Remove</button>
        </div>
        <label class="lbl">Amount (Rs.)</label>
        <input type="number" min="0" step="any" inputmode="decimal" data-field="eamount" value="${escapeHtml(String(x.amount))}" placeholder="0.00" aria-label="Expense amount">
      </article>`).join('');
  refresh();
}

/** Validation messages for expenses (empty amount counts as 0). */
function validateExpenses() {
  const errs = [];
  expenseItems.forEach((x, i) => {
    const label = x.name.trim() || `Expense ${pad(i + 1)}`;
    if (!x.name.trim()) errs.push(`${label}: expense name is required.`);
    if (x.amount !== '' && Number.isNaN(parseValue(x.amount))) errs.push(`${label}: amount must be a number of 0 or more.`);
  });
  return errs;
}

/**
 * Single source of truth for the dashboard, preview and PDF.
 * Reuses calc() / grandTotals() for customers; expenses are kept separate.
 */
function buildReport() {
  const rows = customers.map((c, i) => {
    const t = calc(c);
    return { name: customerName(c, i), bills: c.weights.map((w) => numOrZero(w.value)),
             totalWeight: t.totalWeight, price: numOrZero(c.price), earnings: t.amount };
  });
  const g = grandTotals();
  const expenses = expenseItems.map((x, i) => ({ label: x.name.trim() || `Expense ${pad(i + 1)}`, amount: roundMoney(numOrZero(x.amount)) }));
  const totalExpenses = roundMoney(expenses.reduce((s, x) => s + x.amount, 0));
  const initial = roundMoney(numOrZero(initialBalance));
  const remainingCash = roundMoney(initial - totalExpenses);   // cash only: initial - expenses
  const profit = g.amount;                                      // final profit = total earnings (expenses are NOT deducted; initial balance excluded)
  return { date: new Date().toLocaleDateString('en-GB'), initial, remainingCash, rows, customerCount: customers.length,
           totalWeight: g.weight, totalEarnings: g.amount, expenses, totalExpenses,
           profit, isLoss: profit < 0, result: Math.abs(profit) };
}

/* ---------- Dashboard, summary & preview ---------- */
function renderSummary() {
  const r = buildReport();
  summaryEl.innerHTML = r.rows.length === 0
    ? '<div class="empty">Nothing to summarise yet.</div>'
    : r.rows.map((x) => `<div class="summary-item"><h3>${escapeHtml(x.name)}</h3>
        <div><span>Total Weight</span><span>${fmtWeight(x.totalWeight)}</span></div>
        <div><span>Price Per KG</span><span>${fmtMoney(x.price)}</span></div>
        <div><span>Total Earnings</span><strong>${fmtMoney(x.earnings)}</strong></div></div>`).join('');

  $('gCustomers').textContent = r.customerCount;
  $('gWeight').textContent = fmtWeight(r.totalWeight);
  $('gInitial').textContent = fmtMoney(r.initial);
  $('gRemaining').textContent = fmtSigned(r.remainingCash);
  $('cashCard').className = `dash-card ${r.remainingCash < 0 ? 'cash-neg' : 'cash-pos'}`;
  $('gEarnings').textContent = fmtMoney(r.totalEarnings);
  $('gExpenses').textContent = fmtMoney(r.totalExpenses);
  $('expTotal').textContent = fmtMoney(r.totalExpenses);
  $('gProfit').textContent = (r.isLoss ? '- ' : '') + fmtMoney(r.result);
  $('profitLabel').textContent = r.isLoss ? 'Final Loss' : 'Final Profit';
  $('profitNote').textContent = r.isLoss ? 'Expenses exceed earnings' : 'Equals total earnings';
  $('profitCard').className = `dash-card profit-card ${r.isLoss ? 'loss' : 'profit'}`;

  // Expense validation feedback
  expenseItems.forEach((x) => {
    const card = expenseListEl.querySelector(`[data-eid="${x.id}"]`);
    if (!card) return;
    card.querySelector('[data-field="ename"]').classList.toggle('invalid', !x.name.trim());
    card.querySelector('[data-field="eamount"]').classList.toggle('invalid', x.amount !== '' && Number.isNaN(parseValue(x.amount)));
  });
  initialEl.classList.toggle('invalid', validateInitial().length > 0);
  $('initialError').innerHTML = validateInitial().map((m) => `<p>${escapeHtml(m)}</p>`).join('');
  $('expenseErrors').innerHTML = validateExpenses().map((m) => `<p>${escapeHtml(m)}</p>`).join('');
}

function renderPreview() {
  const r = buildReport();
  const line = '-'.repeat(32), dbl = '='.repeat(32);
  let out = `WEIGHT CALCULATION & PROFIT REPORT\nDate: ${r.date}\n\nINITIAL CASH BALANCE\n${fmtMoney(r.initial)}\n\nCUSTOMER DETAILS\n${dbl}\n`;
  if (r.rows.length === 0) out += '\n(No customers added)\n';
  r.rows.forEach((x) => {
    out += `\n${x.name}\n${line}\n`;
    x.bills.forEach((b, j) => { out += `Bill ${pad(j + 1)}: ${fmtWeight(b)}\n`; });
    out += `Total Weight: ${fmtWeight(x.totalWeight)}\nPrice Per KG: ${fmtMoney(x.price)}\nTotal Earnings: ${fmtMoney(x.earnings)}\n`;
  });
  out += `\n${dbl}\nCUSTOMER EARNINGS\n${fmtMoney(r.totalEarnings)}\n\nEXPENSE BREAKDOWN\n${line}\n`;
  if (r.expenses.length === 0) out += '(No expenses added)\n';
  r.expenses.forEach((x) => { out += `${x.label}: ${fmtMoney(x.amount)}\n`; });
  out += `\nTOTAL EXPENSES\n${fmtMoney(r.totalExpenses)}\n\nREMAINING CASH BALANCE\n${fmtSigned(r.remainingCash)}\n\n${dbl}\n${r.isLoss ? 'FINAL LOSS' : 'FINAL PROFIT'}\n${fmtMoney(r.result)}\n`;
  previewEl.textContent = out;
}

/* ---------- Messages ---------- */
function showMessage(lines) {
  messageEl.innerHTML = lines.map((l) => `<div>${escapeHtml(l)}</div>`).join('');
  messageEl.hidden = false;
  messageEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
}
const hideMessage = () => { messageEl.hidden = true; };

/* ---------- PDF ---------- */
function downloadPdf() {
  hideMessage();
  if (customers.length === 0) return showMessage(['Add at least one customer before downloading the PDF.']);
  const problems = [];
  customers.forEach((c, i) => validate(c).forEach((m) => problems.push(`${customerName(c, i)}: ${m}`)));
  validateInitial().forEach((m) => problems.push(m));
  validateExpenses().forEach((m) => problems.push(m));
  if (problems.length) return showMessage(['Please fix these issues first:', ...problems]);
  if (!window.jspdf) return showMessage(['PDF library failed to load. Check your internet connection and reload.']);

  const r = buildReport();                       // same data as the on-screen preview
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF();
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const bold = { fontStyle: 'bold' };
  const common = { theme: 'grid', margin: { left: 14, right: 14 }, columnStyles: { 1: { halign: 'right' } } };

  // Title band
  doc.setFillColor(37, 99, 235); doc.rect(0, 0, pageW, 28, 'F');
  doc.setTextColor(255); doc.setFont('helvetica', 'bold'); doc.setFontSize(17);
  doc.text('WEIGHT CALCULATION & PROFIT REPORT', pageW / 2, 13, { align: 'center' });
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10);
  doc.text(`Generated: ${new Date().toLocaleString('en-GB')}`, pageW / 2, 21, { align: 'center' });
  doc.setTextColor(0);

  let y = 38;
  const section = (title) => {
    if (y > pageH - 40) { doc.addPage(); y = 20; }
    doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.setTextColor(30, 64, 175);
    doc.text(title, 14, y); doc.setDrawColor(30, 64, 175); doc.line(14, y + 2, pageW - 14, y + 2);
    doc.setTextColor(0); y += 7;
  };
  const after = () => { y = doc.lastAutoTable.finalY + 10; };

  // 0. Initial cash balance
  section('INITIAL CASH BALANCE');
  doc.autoTable({ ...common, startY: y,
    body: [[{ content: 'Initial Cash Balance', styles: bold }, { content: fmtMoney(r.initial), styles: { ...bold, textColor: [29, 78, 216] } }]] });
  after();

  // 1. Customer details
  section('CUSTOMER DETAILS');
  r.rows.forEach((x) => {
    doc.autoTable({ ...common, startY: y,
      head: [[{ content: x.name, colSpan: 2, styles: { halign: 'left' } }]],
      body: [
        ...x.bills.map((b, j) => [`Bill ${pad(j + 1)}`, fmtWeight(b)]),
        [{ content: 'Total Weight', styles: bold }, { content: fmtWeight(x.totalWeight), styles: bold }],
        [{ content: 'Price Per KG', styles: bold }, { content: fmtMoney(x.price), styles: bold }],
        [{ content: 'Total Earnings', styles: { ...bold, fillColor: [219, 234, 254] } }, { content: fmtMoney(x.earnings), styles: { ...bold, fillColor: [219, 234, 254] } }]
      ],
      headStyles: { fillColor: [37, 99, 235] } });
    after();
  });

  // 2. Total earnings
  section('CUSTOMER EARNINGS');
  doc.autoTable({ ...common, startY: y,
    body: [
      ['Total Customers', String(r.customerCount)],
      ['Total Weight', fmtWeight(r.totalWeight)],
      [{ content: 'Total Earnings', styles: bold }, { content: fmtMoney(r.totalEarnings), styles: bold }]
    ] });
  after();

  // 3. Expense breakdown
  section('EXPENSE BREAKDOWN');
  doc.autoTable({ ...common, startY: y,
    body: [
      ...(r.expenses.length ? r.expenses.map((x) => [x.label, fmtMoney(x.amount)]) : [['No expenses added', fmtMoney(0)]]),
      [{ content: 'Total Expenses', styles: { ...bold, fillColor: [255, 237, 213], textColor: [194, 65, 12] } },
       { content: fmtMoney(r.totalExpenses), styles: { ...bold, fillColor: [255, 237, 213], textColor: [194, 65, 12] } }]
    ] });
  after();

  // 3b. Remaining cash balance
  section('REMAINING CASH BALANCE');
  const cashCol = r.remainingCash < 0 ? [185, 28, 28] : [4, 120, 87];
  doc.autoTable({ ...common, startY: y,
    body: [
      ['Initial Cash Balance', fmtMoney(r.initial)],
      ['Total Expenses', `- ${fmtMoney(r.totalExpenses)}`],
      [{ content: 'Remaining Cash Balance', styles: { ...bold, textColor: cashCol } }, { content: fmtSigned(r.remainingCash), styles: { ...bold, textColor: cashCol } }]
    ] });
  after();

  // 4. Final result
  section(r.isLoss ? 'FINAL LOSS' : 'FINAL PROFIT');
  const col = r.isLoss ? [185, 28, 28] : [5, 150, 105];
  doc.autoTable({ ...common, startY: y,
    body: [
      ['Total Earnings', fmtMoney(r.totalEarnings)],
      [{ content: r.isLoss ? 'FINAL LOSS' : 'FINAL PROFIT', styles: { ...bold, fontSize: 13, fillColor: col, textColor: 255 } },
       { content: fmtMoney(r.result), styles: { ...bold, fontSize: 13, fillColor: col, textColor: 255 } }]
    ] });

  // Page numbers
  const pages = doc.internal.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p); doc.setFontSize(9); doc.setFont('helvetica', 'normal'); doc.setTextColor(120);
    doc.text(`Page ${p} of ${pages}`, pageW / 2, pageH - 8, { align: 'center' });
  }
  doc.save(`weight-profit-report-${new Date().toISOString().slice(0, 10)}.pdf`);
}

/* ---------- Events (delegated so they survive re-rendering) ---------- */
$('addCustomerBtn').addEventListener('click', addCustomer);
$('downloadBtn').addEventListener('click', downloadPdf);

listEl.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  const cid = btn.closest('.card').dataset.id;
  if (btn.dataset.action === 'add-weight') addWeight(cid);
  else if (btn.dataset.action === 'remove-weight') removeWeight(cid, btn.dataset.wid);
  else if (btn.dataset.action === 'remove-customer') removeCustomer(cid);
});

listEl.addEventListener('input', (e) => {
  const inp = e.target.closest('[data-field]');
  if (!inp) return;
  const c = customers.find((x) => x.id === inp.closest('.card').dataset.id);
  if (!c) return;
  if (inp.dataset.field === 'name') c.name = inp.value;
  else if (inp.dataset.field === 'price') c.price = inp.value;
  else { const w = c.weights.find((x) => x.id === inp.dataset.wid); if (w) w.value = inp.value; }
  hideMessage();
  refresh();
});

// Initial balance input
initialEl.addEventListener('input', () => { initialBalance = initialEl.value; hideMessage(); refresh(); });

// Expenses: add / remove / edit
$('addExpenseBtn').addEventListener('click', addExpense);

expenseListEl.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-action="remove-expense"]');
  if (btn) removeExpense(btn.closest('.expense-item').dataset.eid);
});

expenseListEl.addEventListener('input', (e) => {
  const inp = e.target.closest('[data-field]');
  if (!inp) return;
  const x = expenseItems.find((it) => it.id === inp.closest('.expense-item').dataset.eid);
  if (!x) return;
  if (inp.dataset.field === 'ename') x.name = inp.value; else x.amount = inp.value;
  hideMessage();
  refresh();
});

// Block characters that make no sense for non-negative decimals
document.addEventListener('keydown', (e) => {
  if (e.target.type === 'number' && ['-', '+', 'e', 'E'].includes(e.key)) e.preventDefault();
});

/* ---------- Init ---------- */
renderExpenses();
addCustomer();
