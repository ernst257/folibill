(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.FolioBillCalc = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function clampNum(val, min, max) {
    const n = Number(val);
    if (!Number.isFinite(n)) return min;
    if (n < min) return min;
    if (max !== undefined && n > max) return max;
    return n;
  }

  function sanitizeDoc(doc) {
    if (!doc || typeof doc !== 'object') return null;
    const items = Array.isArray(doc.items)
      ? doc.items.map((it) => ({
          desc: String((it && it.desc) || ''),
          qty: clampNum(it && it.qty, 0),
          rate: clampNum(it && it.rate, 0)
        }))
      : [];
    return {
      ...doc,
      items,
      discountType: doc.discountType === 'fixed' ? 'fixed' : 'percent',
      discountValue: doc.discountType === 'fixed'
        ? clampNum(doc.discountValue, 0)
        : clampNum(doc.discountValue, 0, 100),
      taxRate: clampNum(doc.taxRate, 0, 100),
      shippingFee: clampNum(doc.shippingFee, 0)
    };
  }

  function calcTotals(doc) {
    const safe = sanitizeDoc(doc) || { items: [], discountType: 'percent', discountValue: 0, taxRate: 0, shippingFee: 0 };
    const subtotal = safe.items.reduce((acc, it) => acc + it.qty * it.rate, 0);
    const rawDiscount = safe.discountType === 'fixed'
      ? safe.discountValue
      : subtotal * (safe.discountValue / 100);
    // Clamp discount so it never exceeds subtotal or drops below 0
    const discount = clampNum(rawDiscount, 0, subtotal);
    const taxable = Math.max(0, subtotal - discount);
    const tax = taxable * (safe.taxRate / 100);
    const shipping = safe.shippingFee;
    const total = taxable + tax + shipping;
    return { subtotal, discount, taxable, tax, shipping, total };
  }

  function validateBackupPayload(parsed) {
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, reason: 'Root must be a JSON object.' };
    }
    if (!parsed.current || typeof parsed.current !== 'object' || !Array.isArray(parsed.current.items)) {
      return { ok: false, reason: 'Missing valid current document with items array.' };
    }
    if (parsed.docs !== undefined && !Array.isArray(parsed.docs)) {
      return { ok: false, reason: 'docs must be an array.' };
    }
    if (parsed.clients !== undefined && !Array.isArray(parsed.clients)) {
      return { ok: false, reason: 'clients must be an array.' };
    }
    if (parsed.ledger !== undefined && !Array.isArray(parsed.ledger)) {
      return { ok: false, reason: 'ledger must be an array.' };
    }
    return {
      ok: true,
      data: {
        current: sanitizeDoc(parsed.current),
        docs: (parsed.docs || []).map(sanitizeDoc).filter(Boolean),
        clients: (parsed.clients || []).filter((c) => c && typeof c === 'object'),
        ledger: (parsed.ledger || []).filter((r) => r && typeof r === 'object' && Number.isFinite(Number(r.amount)) && Number(r.amount) >= 0)
      }
    };
  }

  function groupLedgerByCurrency(rows, fallbackCurrency) {
    const groups = {};
    (rows || []).forEach((r) => {
      const cur = r.currency || fallbackCurrency || 'USD';
      if (!groups[cur]) groups[cur] = { income: 0, expense: 0, net: 0 };
      const amt = clampNum(r.amount, 0);
      if (r.type === 'income') groups[cur].income += amt;
      else groups[cur].expense += amt;
      groups[cur].net = groups[cur].income - groups[cur].expense;
    });
    return groups;
  }

  function nextDocNumber(type, existingDocs, fallbackNumber) {
    const prefix = type === 'quote' ? 'QT' : type === 'receipt' ? 'RC' : 'INV';
    const d = new Date();
    const ym = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}`;
    const base = `${prefix}-${ym}-`;
    let maxSeq = 0;
    const allNums = (existingDocs || []).map((x) => String(x && x.number || ''));
    if (fallbackNumber) allNums.push(String(fallbackNumber));
    allNums.forEach((n) => {
      if (n.startsWith(base)) {
        const seq = parseInt(n.slice(base.length), 10);
        if (Number.isFinite(seq) && seq > maxSeq) maxSeq = seq;
      }
    });
    return `${base}${String(maxSeq + 1).padStart(3, '0')}`;
  }

  return { clampNum, sanitizeDoc, calcTotals, validateBackupPayload, groupLedgerByCurrency, nextDocNumber };
});
