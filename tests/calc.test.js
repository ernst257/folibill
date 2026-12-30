'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const calc = require('../calc.js');

function testCalcTotals() {
  const r1 = calc.calcTotals({ items: [{ desc: 'Item A', qty: 2, rate: 500 }], discountType: 'percent', discountValue: 10, taxRate: 5, shippingFee: 0 });
  assert.strictEqual(r1.subtotal, 1000); assert.strictEqual(r1.discount, 100); assert.strictEqual(r1.taxable, 900); assert.strictEqual(r1.tax, 45); assert.strictEqual(r1.total, 945);
  const r2 = calc.calcTotals({ items: [{ desc: 'Item A', qty: 1, rate: 1000 }], discountType: 'fixed', discountValue: 200, taxRate: 0, shippingFee: 100 });
  assert.strictEqual(r2.discount, 200); assert.strictEqual(r2.total, 900);
  const r3 = calc.calcTotals({ items: [{ desc: 'Item A', qty: 1, rate: 1000 }], discountType: 'fixed', discountValue: 1500, taxRate: 0, shippingFee: 100 });
  assert.strictEqual(r3.subtotal, 1000); assert.strictEqual(r3.discount, 1000); assert.strictEqual(r3.taxable, 0); assert.strictEqual(r3.total, 100);
  const r4 = calc.calcTotals({ items: [], discountType: 'fixed', discountValue: 100, taxRate: 5, shippingFee: 0 });
  assert.strictEqual(r4.discount, 0); assert.strictEqual(r4.total, 0);
  const r5 = calc.calcTotals({ items: [{ desc: 'Neg', qty: -5, rate: -200 }], discountType: 'percent', discountValue: 250, taxRate: -10, shippingFee: -50 });
  assert.strictEqual(r5.subtotal, 0); assert.strictEqual(r5.discount, 0); assert.strictEqual(r5.tax, 0); assert.strictEqual(r5.shipping, 0); assert.strictEqual(r5.total, 0);
}
function testBackupValidation() {
  assert.strictEqual(calc.validateBackupPayload(null).ok, false);
  assert.strictEqual(calc.validateBackupPayload([]).ok, false);
  assert.strictEqual(calc.validateBackupPayload({ current: {} }).ok, false);
  assert.strictEqual(calc.validateBackupPayload({ current: { items: [] }, docs: 'bad' }).ok, false);
  const valid = calc.validateBackupPayload({ current: { items: [{ desc: 'Work', qty: -1, rate: 100 }] }, docs: [], clients: [], ledger: [{ amount: 500, type: 'income', currency: 'USD' }, { amount: -9, type: 'income' }] });
  assert.strictEqual(valid.ok, true); assert.strictEqual(valid.data.current.items[0].qty, 0); assert.strictEqual(valid.data.ledger.length, 1);
}
function testMultiCurrencyLedger() {
  const g = calc.groupLedgerByCurrency([{ type: 'income', amount: 1000, currency: 'USD' }, { type: 'expense', amount: 200, currency: 'USD' }, { type: 'income', amount: 30000, currency: 'TWD' }, { type: 'income', amount: 100000, currency: 'JPY' }], 'USD');
  assert.strictEqual(g.USD.income, 1000); assert.strictEqual(g.USD.net, 800); assert.strictEqual(g.TWD.income, 30000); assert.strictEqual(g.JPY.income, 100000); assert.strictEqual(Object.keys(g).length, 3);
}
function testI18nCompleteness() {
  const root = path.join(__dirname, '..');
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const keys = [...new Set([...html.matchAll(/data-i18n="([^"]+)"/g)].map((m) => m[1]))];
  const ctx = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(root, 'i18n.js'), 'utf8'), ctx);
  const dict = ctx.window.FOLIOBILL_I18N;
  const langs = Object.keys(dict);
  assert.strictEqual(langs.length, 8);
  const enKeys = Object.keys(dict.en);
  langs.forEach((l) => { keys.forEach((k) => assert.ok(dict[l][k], `Missing HTML key ${l}.${k}`)); enKeys.forEach((k) => assert.ok(dict[l][k], `Missing dict key ${l}.${k}`)); });
}
testCalcTotals(); testBackupValidation(); testMultiCurrencyLedger(); testI18nCompleteness();
console.log('ALL_FOLIOBILL_TESTS_PASSED');
