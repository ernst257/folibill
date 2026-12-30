(function () {
  'use strict';

  const CFG = window.FOLIOBILL_CONFIG || { edition: 'free', buyUrl: '#', freeMaxDrafts: 2, freeMaxClients: 2 };
  const CALC = window.FolioBillCalc;
  const IS_PRO = CFG.edition === 'pro';
  const I18N = window.FOLIOBILL_I18N;
  const CURRENCIES = ['USD', 'TWD', 'EUR', 'JPY', 'GBP', 'KRW', 'CNY', 'HKD', 'SGD', 'AUD', 'CAD', 'CHF'];
  const ACCENT_COLORS = ['#18181b', '#1e40af', '#0f766e', '#6d28d9', '#be123c', '#c2410c'];
  const STORAGE_KEY = IS_PRO ? 'foliobill_pro_store_v2' : 'foliobill_free_store_v2';

  const $ = (id) => document.getElementById(id);

  function detectLang() {
    const saved = localStorage.getItem('foliobill_lang');
    if (saved && I18N[saved]) return saved;
    const nav = (navigator.language || 'en').toLowerCase();
    if (nav.startsWith('zh-tw') || nav.startsWith('zh-hk') || nav.startsWith('zh-hant')) return 'zh-TW';
    if (nav.startsWith('zh')) return 'zh-CN';
    if (nav.startsWith('ja')) return 'ja';
    if (nav.startsWith('ko')) return 'ko';
    if (nav.startsWith('es')) return 'es';
    if (nav.startsWith('de')) return 'de';
    if (nav.startsWith('fr')) return 'fr';
    return 'en';
  }

  let lang = detectLang();

  function t(key) {
    return (I18N[lang] && I18N[lang][key]) || (I18N.en && I18N.en[key]) || key;
  }

  function todayStr(offsetDays = 0) {
    const d = new Date();
    d.setDate(d.getDate() + offsetDays);
    return d.toISOString().slice(0, 10);
  }

  function uid() {
    return 'id_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function defaultDoc(type = 'invoice') {
    const prefix = type === 'quote' ? 'QT' : type === 'receipt' ? 'RC' : 'INV';
    const d = new Date();
    const num = `${prefix}-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}-001`;
    return {
      id: uid(),
      type,
      number: num,
      currency: lang === 'zh-TW' ? 'TWD' : lang === 'ja' ? 'JPY' : lang === 'ko' ? 'KRW' : lang === 'zh-CN' ? 'CNY' : lang === 'de' || lang === 'fr' || lang === 'es' ? 'EUR' : 'USD',
      status: 'draft',
      issueDate: todayStr(0),
      dueDate: todayStr(14),
      sender: {
        name: lang === 'zh-TW' ? '晨光設計工作室' : 'Northstar Design Studio',
        email: 'billing@northstar.studio',
        phone: lang === 'zh-TW' ? '+886 2-2345-6789' : '+1 (415) 555-0148',
        taxId: lang === 'zh-TW' ? '83910247' : 'US-84-291042',
        address: lang === 'zh-TW' ? '台北市信義區松仁路 100 號 12F' : '548 Market St, San Francisco, CA',
        logo: ''
      },
      client: {
        name: lang === 'zh-TW' ? '晴空數位科技有限公司' : 'Horizon Labs Inc.',
        email: 'finance@horizonlabs.co',
        phone: '',
        taxId: lang === 'zh-TW' ? '52841093' : '',
        address: lang === 'zh-TW' ? '台北市大安區復興南路一段 200 號' : '220 Broadway, New York, NY 10007'
      },
      items: lang === 'zh-TW' ? [
        { desc: '品牌視覺識別與設計規範', qty: 1, rate: 28000 },
        { desc: '響應式形象官網切版與開發', qty: 1, rate: 45000 },
        { desc: '上線前效能調校與 QA 測試', qty: 2, rate: 6000 }
      ] : [
        { desc: 'Brand Identity & Design System', qty: 1, rate: 1800 },
        { desc: 'Responsive Marketing Website Build', qty: 1, rate: 2400 },
        { desc: 'Performance Tuning & QA Sprint', qty: 2, rate: 300 }
      ],
      discountType: 'percent',
      discountValue: 0,
      taxLabel: t('defaultTaxLabel'),
      taxRate: lang === 'zh-TW' ? 5 : 0,
      shippingFee: 0,
      paymentInfo: t('defaultPayment'),
      notes: t('defaultNotes'),
      template: 'classic',
      accentColor: '#18181b',
      showSignature: false
    };
  }

  function loadStore() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.current) return parsed;
      }
    } catch (_) { /* ignore corrupted storage */ }
    return {
      current: defaultDoc('invoice'),
      docs: [],
      clients: [],
      ledger: []
    };
  }

  let store = loadStore();

  function persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    } catch (_) {
      showToast('Local storage full (try a smaller logo image).');
    }
  }

  function showToast(msg) {
    const el = $('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => el.classList.remove('show'), 2600);
  }

  function fmtMoney(amount, currency) {
    const num = Number(amount) || 0;
    const zeroDec = ['JPY', 'KRW', 'TWD'].includes(currency) && Number.isInteger(num);
    try {
      const formatted = new Intl.NumberFormat(lang, {
        style: 'currency',
        currency: currency || 'USD',
        minimumFractionDigits: zeroDec ? 0 : (currency === 'JPY' || currency === 'KRW' ? 0 : 2),
        maximumFractionDigits: currency === 'JPY' || currency === 'KRW' ? 0 : 2
      }).format(num);
      if (currency === 'TWD' && !formatted.includes('NT')) {
        return 'NT' + formatted;
      }
      return formatted;
    } catch (_) {
      return `${currency} ${num.toFixed(2)}`;
    }
  }

  function calcTotals(doc) {
    return CALC.calcTotals(doc);
  }

  function escapeHtml(s) {
    return String(s ?? '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }

  function applyEditionUI() {
    const badge = $('editionBadge');
    badge.textContent = IS_PRO ? t('editionPro') : t('editionFree');
    badge.className = 'badge-edition ' + (IS_PRO ? 'badge-pro' : 'badge-free');

    ['btnUpgradeTop', 'btnUpgradeBanner', 'btnUpgradeLedger'].forEach((id) => {
      const el = $(id);
      if (el) {
        el.href = CFG.buyUrl || '#';
        if (IS_PRO) el.style.display = 'none';
      }
    });
    $('upgradeBanner').style.display = IS_PRO ? 'none' : 'flex';
    $('pvWatermark').style.display = IS_PRO ? 'none' : 'block';
    $('ledgerProTag').style.display = IS_PRO ? 'none' : 'inline-block';
    document.querySelectorAll('.pro-indicator').forEach((el) => {
      el.style.display = IS_PRO ? 'none' : 'inline-block';
    });
    $('ledgerLockedCard').style.display = IS_PRO ? 'none' : 'block';
    $('ledgerContent').style.display = IS_PRO ? 'block' : 'none';
  }

  function applyTranslations() {
    document.documentElement.lang = lang;
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n');
      el.textContent = t(key);
    });
    applyEditionUI();
    renderClientQuickLoad();
    renderPreview();
    renderHistory();
    renderLedger();
  }

  function initSelectors() {
    const langSel = $('langSelect');
    langSel.innerHTML = Object.keys(I18N).map((code) =>
      `<option value="${code}">${escapeHtml(I18N[code].langName)}</option>`
    ).join('');
    langSel.value = lang;
    langSel.addEventListener('change', () => {
      lang = langSel.value;
      localStorage.setItem('foliobill_lang', lang);
      applyTranslations();
    });

    const curSel = $('docCurrency');
    curSel.innerHTML = CURRENCIES.map((c) => `<option value="${c}">${c}</option>`).join('');

    const swatchRow = $('swatchRow');
    swatchRow.innerHTML = ACCENT_COLORS.map((hex) =>
      `<button type="button" class="swatch" data-color="${hex}" style="background:${hex}" aria-label="${hex}"></button>`
    ).join('');
    swatchRow.addEventListener('click', (e) => {
      const btn = e.target.closest('.swatch');
      if (!btn) return;
      if (!IS_PRO) {
        showToast(t('proLockedMsg'));
        return;
      }
      store.current.accentColor = btn.dataset.color;
      syncAccentUI();
      persist();
      renderPreview();
    });
  }

  function syncAccentUI() {
    const color = IS_PRO ? (store.current.accentColor || '#18181b') : '#18181b';
    document.documentElement.style.setProperty('--accent', color);
    document.querySelectorAll('.swatch').forEach((s) => {
      s.classList.toggle('active', s.dataset.color === color);
    });
    const activeTpl = IS_PRO ? (store.current.template || 'classic') : 'classic';
    document.querySelectorAll('.tpl-card').forEach((c) => {
      c.classList.toggle('active', c.dataset.tpl === activeTpl);
    });
  }

  function applyZoom(scale) {
    const scaler = $('sheetScaler');
    if (!scaler) return;
    if (window.innerWidth <= 960) {
      scaler.style.transform = 'none';
      scaler.style.marginBottom = '0';
      return;
    }
    scaler.style.transform = `scale(${scale})`;
    const sheet = $('previewSheet');
    const fullH = sheet ? sheet.offsetHeight : 1122;
    scaler.style.marginBottom = `${Math.round(fullH * (scale - 1))}px`;
    document.querySelectorAll('.zoom-btn').forEach((b) => {
      b.classList.toggle('active', Number(b.dataset.zoom) === scale);
    });
  }

  function syncFormFromDoc() {
    const d = store.current;
    $('docType').value = d.type;
    $('docNumber').value = d.number;
    $('docCurrency').value = d.currency;
    $('docStatus').value = d.status;
    $('issueDate').value = d.issueDate;
    $('dueDate').value = d.dueDate;

    $('senderName').value = d.sender.name || '';
    $('senderEmail').value = d.sender.email || '';
    $('senderPhone').value = d.sender.phone || '';
    $('senderTaxId').value = d.sender.taxId || '';
    $('senderAddress').value = d.sender.address || '';

    $('clientName').value = d.client.name || '';
    $('clientEmail').value = d.client.email || '';
    $('clientPhone').value = d.client.phone || '';
    $('clientTaxId').value = d.client.taxId || '';
    $('clientAddress').value = d.client.address || '';

    $('discountType').value = d.discountType || 'percent';
    $('discountValue').value = d.discountValue ?? 0;
    $('taxLabel').value = d.taxLabel || t('defaultTaxLabel');
    $('taxRate').value = d.taxRate ?? 0;
    $('shippingFee').value = d.shippingFee ?? 0;
    $('paymentInfo').value = d.paymentInfo || '';
    $('notes').value = d.notes || '';
    $('tplSelect').value = IS_PRO ? (d.template || 'classic') : 'classic';
    $('showSignature').checked = !!d.showSignature;

    syncAccentUI();
    renderItemsEditor();
    renderPreview();
  }

  function renderItemsEditor() {
    const wrap = $('itemsList');
    wrap.innerHTML = '';
    (store.current.items || []).forEach((it, idx) => {
      const row = document.createElement('div');
      row.className = 'item-row';
      row.innerHTML = `
        <input type="text" data-idx="${idx}" data-field="desc" placeholder="${escapeHtml(t('itemPlaceholder'))}" value="${escapeHtml(it.desc)}">
        <input type="number" data-idx="${idx}" data-field="qty" step="any" min="0" value="${it.qty}">
        <input type="number" data-idx="${idx}" data-field="rate" step="any" min="0" value="${it.rate}">
        <button type="button" class="item-remove" data-remove="${idx}" aria-label="Remove">×</button>
      `;
      wrap.appendChild(row);
    });
  }

  function renderPreview() {
    const d = store.current;
    const sheet = $('previewSheet');
    const tpl = IS_PRO ? (d.template || 'classic') : 'classic';
    sheet.className = `sheet tpl-${tpl}`;

    const pvLogo = $('pvLogo');
    if (d.sender.logo) {
      pvLogo.src = d.sender.logo;
      pvLogo.style.display = 'block';
    } else {
      pvLogo.style.display = 'none';
    }

    $('pvSenderName').textContent = d.sender.name || '';
    const senderParts = [d.sender.address, d.sender.phone, d.sender.email, d.sender.taxId ? `${t('lblTaxId')}: ${d.sender.taxId}` : ''].filter(Boolean);
    $('pvSenderDetails').textContent = senderParts.join('\n');

    const typeKey = d.type === 'quote' ? 'docTypeQuote' : d.type === 'receipt' ? 'docTypeReceipt' : 'docTypeInvoice';
    $('pvDocType').textContent = t(typeKey);
    $('pvDocNumber').textContent = d.number || '';

    const stEl = $('pvStatus');
    stEl.className = `status-pill status-${d.status}`;
    const stMap = { draft: 'statusDraft', sent: 'statusSent', paid: 'statusPaid', overdue: 'statusOverdue' };
    stEl.textContent = t(stMap[d.status] || 'statusDraft');

    $('pvClientName').textContent = d.client.name || '';
    const clientParts = [d.client.address, d.client.phone, d.client.email, d.client.taxId ? `${t('lblTaxId')}: ${d.client.taxId}` : ''].filter(Boolean);
    $('pvClientDetails').textContent = clientParts.join('\n');

    $('pvIssueDate').textContent = d.issueDate || '';
    $('pvDueDate').textContent = d.dueDate || '';
    $('pvCurrency').textContent = d.currency || 'USD';

    const tbody = $('pvItemsBody');
    tbody.innerHTML = (d.items || []).map((it) => {
      const amt = (Number(it.qty) || 0) * (Number(it.rate) || 0);
      return `
        <tr>
          <td>${escapeHtml(it.desc)}</td>
          <td class="num">${Number(it.qty) || 0}</td>
          <td class="num">${escapeHtml(fmtMoney(it.rate, d.currency))}</td>
          <td class="num">${escapeHtml(fmtMoney(amt, d.currency))}</td>
        </tr>
      `;
    }).join('');

    const tot = calcTotals(d);
    const lines = [
      `<div class="totals-line"><span>${escapeHtml(t('lblSubtotal'))}</span><span>${escapeHtml(fmtMoney(tot.subtotal, d.currency))}</span></div>`
    ];
    if (tot.discount > 0) {
      const dLabel = d.discountType === 'percent' ? `${t('lblDiscount')} (${d.discountValue}%)` : t('lblDiscount');
      lines.push(`<div class="totals-line"><span>${escapeHtml(dLabel)}</span><span>- ${escapeHtml(fmtMoney(tot.discount, d.currency))}</span></div>`);
    }
    if ((Number(d.taxRate) || 0) > 0) {
      lines.push(`<div class="totals-line"><span>${escapeHtml(d.taxLabel || t('defaultTaxLabel'))} (${d.taxRate}%)</span><span>${escapeHtml(fmtMoney(tot.tax, d.currency))}</span></div>`);
    }
    if (tot.shipping > 0) {
      lines.push(`<div class="totals-line"><span>${escapeHtml(t('lblShipping'))}</span><span>${escapeHtml(fmtMoney(tot.shipping, d.currency))}</span></div>`);
    }
    lines.push(`<div class="totals-line grand"><span>${escapeHtml(t('lblTotal'))}</span><span>${escapeHtml(fmtMoney(tot.total, d.currency))}</span></div>`);
    $('pvTotals').innerHTML = lines.join('');

    $('pvPayment').textContent = d.paymentInfo || '';
    $('pvNotes').textContent = d.notes || '';
    $('pvSignRow').style.display = d.showSignature ? 'grid' : 'none';
  }

  function renderClientQuickLoad() {
    const sel = $('clientQuickLoad');
    sel.innerHTML = `<option value="">${escapeHtml(t('lblLoadClient'))}</option>` +
      store.clients.map((c) => `<option value="${c.id}">${escapeHtml(c.name || c.email)}</option>`).join('');
  }

  function renderHistory() {
    const docsWrap = $('savedDocsWrap');
    const q = ($('docSearchInput')?.value || '').trim().toLowerCase();
    const typeFilter = $('docFilterType')?.value || 'all';
    const filteredDocs = store.docs.filter((doc) => {
      if (typeFilter !== 'all' && doc.type !== typeFilter) return false;
      if (!q) return true;
      const hay = `${doc.number || ''} ${doc.client?.name || ''} ${doc.issueDate || ''} ${doc.status || ''}`.toLowerCase();
      return hay.includes(q);
    });
    if (!filteredDocs.length) {
      docsWrap.innerHTML = `<div class="empty-state">${escapeHtml(t('emptyDocs'))}</div>`;
    } else {
      docsWrap.innerHTML = `<table class="data-table"><thead><tr>
        <th>${escapeHtml(t('lblDocNo'))}</th>
        <th>${escapeHtml(t('lblDocType'))}</th>
        <th>${escapeHtml(t('secClient'))}</th>
        <th>${escapeHtml(t('lblIssueDate'))}</th>
        <th class="num">${escapeHtml(t('lblTotal'))}</th>
        <th></th>
      </tr></thead><tbody>` + filteredDocs.map((doc) => {
        const tot = calcTotals(doc).total;
        const tk = doc.type === 'quote' ? 'docTypeQuote' : doc.type === 'receipt' ? 'docTypeReceipt' : 'docTypeInvoice';
        return `<tr>
          <td><strong>${escapeHtml(doc.number)}</strong></td>
          <td>${escapeHtml(t(tk))}</td>
          <td>${escapeHtml(doc.client?.name || '')}</td>
          <td>${escapeHtml(doc.issueDate)}</td>
          <td class="num">${escapeHtml(fmtMoney(tot, doc.currency))}</td>
          <td style="white-space:nowrap;text-align:right;">
            <button class="btn btn-sm" data-open-doc="${doc.id}">${escapeHtml(t('btnLoad'))}</button>
            <button class="btn btn-sm" data-dup-doc="${doc.id}">${escapeHtml(t('btnDuplicate'))}</button>
            <button class="btn btn-sm btn-danger" data-del-doc="${doc.id}">${escapeHtml(t('btnDelete'))}</button>
          </td>
        </tr>`;
      }).join('') + `</tbody></table>`;
    }

    const cliWrap = $('savedClientsWrap');
    if (!store.clients.length) {
      cliWrap.innerHTML = `<div class="empty-state">${escapeHtml(t('emptyClients'))}</div>`;
    } else {
      cliWrap.innerHTML = `<table class="data-table"><thead><tr>
        <th>${escapeHtml(t('lblName'))}</th>
        <th>${escapeHtml(t('lblEmail'))}</th>
        <th>${escapeHtml(t('lblTaxId'))}</th>
        <th></th>
      </tr></thead><tbody>` + store.clients.map((c) => `<tr>
        <td><strong>${escapeHtml(c.name)}</strong></td>
        <td>${escapeHtml(c.email)}</td>
        <td>${escapeHtml(c.taxId)}</td>
        <td style="text-align:right;white-space:nowrap;">
          <button class="btn btn-sm" data-load-client="${c.id}">${escapeHtml(t('btnLoad'))}</button>
          <button class="btn btn-sm btn-danger" data-del-client="${c.id}">${escapeHtml(t('btnDelete'))}</button>
        </td>
      </tr>`).join('') + `</tbody></table>`;
    }
  }

  function renderLedger() {
    if (!IS_PRO) return;
    const rows = store.ledger || [];
    const cur = store.current.currency || 'USD';
    const groups = CALC.groupLedgerByCurrency(rows, cur);
    const currencies = Object.keys(groups);
    if (!currencies.length) {
      $('kpiIncome').textContent = fmtMoney(0, cur);
      $('kpiExpense').textContent = fmtMoney(0, cur);
      $('kpiNet').textContent = fmtMoney(0, cur);
    } else {
      $('kpiIncome').innerHTML = currencies.map((c) => escapeHtml(fmtMoney(groups[c].income, c))).join('<br>');
      $('kpiExpense').innerHTML = currencies.map((c) => escapeHtml(fmtMoney(groups[c].expense, c))).join('<br>');
      $('kpiNet').innerHTML = currencies.map((c) => escapeHtml(fmtMoney(groups[c].net, c))).join('<br>');
      const multi = currencies.length > 1;
      ['kpiIncome', 'kpiExpense', 'kpiNet'].forEach((id) => {
        $(id).style.fontSize = multi ? '18px' : '28px';
        $(id).style.lineHeight = multi ? '1.35' : '';
      });
    }

    const wrap = $('ledgerTableWrap');
    if (!rows.length) {
      wrap.innerHTML = `<div class="empty-state">${escapeHtml(t('emptyLedger'))}</div>`;
      return;
    }
    wrap.innerHTML = `<table class="data-table"><thead><tr>
      <th>${escapeHtml(t('lblDate'))}</th>
      <th>${escapeHtml(t('lblEntryType'))}</th>
      <th>${escapeHtml(t('lblCategory'))}</th>
      <th>${escapeHtml(t('lblEntryNote'))}</th>
      <th class="num">${escapeHtml(t('lblAmount'))}</th>
      <th></th>
    </tr></thead><tbody>` + rows.map((r) => `<tr>
      <td>${escapeHtml(r.date)}</td>
      <td>${escapeHtml(r.type === 'income' ? t('typeIncome') : t('typeExpense'))}</td>
      <td>${escapeHtml(r.category)}</td>
      <td>${escapeHtml(r.note)}</td>
      <td class="num" style="color:${r.type === 'income' ? 'var(--success)' : 'var(--danger)'};font-weight:700;">
        ${r.type === 'income' ? '+' : '-'}${escapeHtml(fmtMoney(r.amount, r.currency || cur))}
      </td>
      <td style="text-align:right;">
        <button class="btn btn-sm btn-danger" data-del-led="${r.id}">${escapeHtml(t('btnDelete'))}</button>
      </td>
    </tr>`).join('') + `</tbody></table>`;
  }

  function bindEvents() {
    // Tabs
    document.querySelectorAll('.nav-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.nav-tab').forEach((b) => b.classList.remove('active'));
        document.querySelectorAll('.view').forEach((v) => v.classList.remove('active'));
        btn.classList.add('active');
        $('view-' + btn.dataset.tab).classList.add('active');
        if (btn.dataset.tab === 'history') renderHistory();
        if (btn.dataset.tab === 'ledger') renderLedger();
      });
    });

    // Top Print
    $('btnPrintTop').addEventListener('click', () => window.print());

    // Simple field bindings
    const simpleMap = [
      ['docType', (v) => store.current.type = v],
      ['docNumber', (v) => store.current.number = v],
      ['docCurrency', (v) => store.current.currency = v],
      ['docStatus', (v) => store.current.status = v],
      ['issueDate', (v) => store.current.issueDate = v],
      ['dueDate', (v) => store.current.dueDate = v],
      ['senderName', (v) => store.current.sender.name = v],
      ['senderEmail', (v) => store.current.sender.email = v],
      ['senderPhone', (v) => store.current.sender.phone = v],
      ['senderTaxId', (v) => store.current.sender.taxId = v],
      ['senderAddress', (v) => store.current.sender.address = v],
      ['clientName', (v) => store.current.client.name = v],
      ['clientEmail', (v) => store.current.client.email = v],
      ['clientPhone', (v) => store.current.client.phone = v],
      ['clientTaxId', (v) => store.current.client.taxId = v],
      ['clientAddress', (v) => store.current.client.address = v],
      ['discountType', (v) => { store.current.discountType = v; if (v === 'percent') store.current.discountValue = CALC.clampNum(store.current.discountValue, 0, 100); }],
      ['discountValue', (v) => store.current.discountValue = store.current.discountType === 'fixed' ? CALC.clampNum(v, 0) : CALC.clampNum(v, 0, 100)],
      ['taxLabel', (v) => store.current.taxLabel = v],
      ['taxRate', (v) => store.current.taxRate = CALC.clampNum(v, 0, 100)],
      ['shippingFee', (v) => store.current.shippingFee = CALC.clampNum(v, 0)],
      ['paymentInfo', (v) => store.current.paymentInfo = v],
      ['notes', (v) => store.current.notes = v]
    ];
    simpleMap.forEach(([id, setter]) => {
      $(id).addEventListener('input', (e) => {
        setter(e.target.value);
        persist();
        renderPreview();
      });
    });

    $('showSignature').addEventListener('change', (e) => {
      store.current.showSignature = e.target.checked;
      persist();
      renderPreview();
    });

    $('tplSelect').addEventListener('change', (e) => {
      if (!IS_PRO && e.target.value !== 'classic') {
        e.target.value = 'classic';
        showToast(t('proLockedMsg'));
        return;
      }
      store.current.template = e.target.value;
      syncAccentUI();
      persist();
      renderPreview();
    });

    const tplGrid = $('tplGrid');
    if (tplGrid) {
      tplGrid.addEventListener('click', (e) => {
        const card = e.target.closest('.tpl-card');
        if (!card) return;
        const tpl = card.dataset.tpl;
        if (!IS_PRO && tpl !== 'classic') {
          showToast(t('proLockedMsg'));
          return;
        }
        store.current.template = tpl;
        $('tplSelect').value = tpl;
        syncAccentUI();
        persist();
        renderPreview();
      });
    }

    const zoomControls = $('zoomControls');
    if (zoomControls) {
      zoomControls.addEventListener('click', (e) => {
        const btn = e.target.closest('.zoom-btn');
        if (!btn) return;
        applyZoom(Number(btn.dataset.zoom));
      });
    }
    window.addEventListener('resize', () => {
      const act = document.querySelector('.zoom-btn.active');
      applyZoom(act ? Number(act.dataset.zoom) : 0.86);
    });

    // Logo upload
    $('senderLogo').addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        store.current.sender.logo = reader.result;
        persist();
        renderPreview();
      };
      reader.readAsDataURL(file);
    });
    $('btnClearLogo').addEventListener('click', () => {
      store.current.sender.logo = '';
      $('senderLogo').value = '';
      persist();
      renderPreview();
    });

    // Items
    $('btnAddItem').addEventListener('click', () => {
      store.current.items.push({ desc: '', qty: 1, rate: 0 });
      persist();
      renderItemsEditor();
      renderPreview();
    });
    $('itemsList').addEventListener('input', (e) => {
      const idx = e.target.dataset.idx;
      const field = e.target.dataset.field;
      if (idx === undefined || !field) return;
      store.current.items[Number(idx)][field] = field === 'desc' ? e.target.value : CALC.clampNum(e.target.value, 0);
      persist();
      renderPreview();
    });
    $('itemsList').addEventListener('click', (e) => {
      const rm = e.target.dataset.remove;
      if (rm === undefined) return;
      store.current.items.splice(Number(rm), 1);
      persist();
      renderItemsEditor();
      renderPreview();
    });

    // Actions
    $('btnNewDoc').addEventListener('click', () => {
      const keepSender = { ...store.current.sender };
      const keepPayment = store.current.paymentInfo;
      const newNum = CALC.nextDocNumber('invoice', store.docs, store.current.number);
      store.current = defaultDoc('invoice');
      store.current.number = newNum;
      store.current.sender = keepSender;
      store.current.paymentInfo = keepPayment;
      persist();
      syncFormFromDoc();
    });

    $('btnSaveDoc').addEventListener('click', () => {
      const existingIdx = store.docs.findIndex((d) => d.id === store.current.id);
      if (existingIdx === -1 && !IS_PRO && store.docs.length >= (CFG.freeMaxDrafts || 2)) {
        showToast(t('limitDraftsMsg'));
        return;
      }
      const copy = JSON.parse(JSON.stringify(store.current));
      if (existingIdx >= 0) store.docs[existingIdx] = copy;
      else store.docs.unshift(copy);
      persist();
      renderHistory();
      showToast(t('savedOk'));
    });

    function convertDoc(targetType) {
      if (!IS_PRO) {
        showToast(t('proLockedMsg'));
        return;
      }
      const copy = JSON.parse(JSON.stringify(store.current));
      copy.id = uid();
      copy.type = targetType;
      copy.number = copy.number.replace(/^(QT|INV|RC)/, targetType === 'receipt' ? 'RC' : 'INV');
      copy.issueDate = todayStr(0);
      if (targetType === 'receipt') copy.status = 'paid';
      store.current = copy;
      persist();
      syncFormFromDoc();
      showToast(t('convertedOk'));
    }
    $('btnConvertInv').addEventListener('click', () => convertDoc('invoice'));
    $('btnConvertRec').addEventListener('click', () => convertDoc('receipt'));

    $('btnAddToLedger').addEventListener('click', () => {
      if (!IS_PRO) {
        showToast(t('proLockedMsg'));
        return;
      }
      const tot = calcTotals(store.current).total;
      store.ledger.unshift({
        id: uid(),
        type: 'income',
        date: store.current.issueDate || todayStr(0),
        category: t(store.current.type === 'quote' ? 'docTypeQuote' : store.current.type === 'receipt' ? 'docTypeReceipt' : 'docTypeInvoice'),
        note: `${store.current.number} — ${store.current.client?.name || ''}`,
        amount: tot,
        currency: store.current.currency
      });
      persist();
      renderLedger();
      showToast(t('ledgerAddedOk'));
    });

    // Save / Load Client
    $('btnSaveClient').addEventListener('click', () => {
      if (!store.current.client.name) return;
      const existing = store.clients.findIndex((c) => c.name === store.current.client.name);
      if (existing === -1 && !IS_PRO && store.clients.length >= (CFG.freeMaxClients || 2)) {
        showToast(t('limitClientsMsg'));
        return;
      }
      const cObj = { ...store.current.client, id: existing >= 0 ? store.clients[existing].id : uid() };
      if (existing >= 0) store.clients[existing] = cObj;
      else store.clients.unshift(cObj);
      persist();
      renderClientQuickLoad();
      renderHistory();
      showToast(t('clientSavedOk'));
    });

    $('clientQuickLoad').addEventListener('change', (e) => {
      const c = store.clients.find((x) => x.id === e.target.value);
      if (!c) return;
      store.current.client = { name: c.name, email: c.email, phone: c.phone, taxId: c.taxId, address: c.address };
      persist();
      syncFormFromDoc();
      e.target.value = '';
    });

    // History delegates
    $('savedDocsWrap').addEventListener('click', (e) => {
      const openId = e.target.dataset.openDoc;
      const dupId = e.target.dataset.dupDoc;
      const delId = e.target.dataset.delDoc;
      if (openId) {
        const found = store.docs.find((d) => d.id === openId);
        if (found) {
          store.current = JSON.parse(JSON.stringify(found));
          persist();
          syncFormFromDoc();
          document.querySelector('[data-tab="editor"]').click();
        }
      } else if (dupId) {
        if (!IS_PRO && store.docs.length >= (CFG.freeMaxDrafts || 2)) {
          showToast(t('limitDraftsMsg'));
          return;
        }
        const found = store.docs.find((d) => d.id === dupId);
        if (found) {
          const copy = JSON.parse(JSON.stringify(found));
          copy.id = uid();
          copy.number = CALC.nextDocNumber(copy.type, store.docs, store.current.number);
          copy.issueDate = todayStr(0);
          copy.status = 'draft';
          store.docs.unshift(copy);
          persist();
          renderHistory();
          showToast(t('savedOk'));
        }
      } else if (delId && confirm(t('confirmDelete'))) {
        store.docs = store.docs.filter((d) => d.id !== delId);
        persist();
        renderHistory();
        showToast(t('deletedOk'));
      }
    });

    $('savedClientsWrap').addEventListener('click', (e) => {
      const loadId = e.target.dataset.loadClient;
      const delId = e.target.dataset.delClient;
      if (loadId) {
        const c = store.clients.find((x) => x.id === loadId);
        if (c) {
          store.current.client = { name: c.name, email: c.email, phone: c.phone, taxId: c.taxId, address: c.address };
          persist();
          syncFormFromDoc();
          document.querySelector('[data-tab="editor"]').click();
        }
      } else if (delId && confirm(t('confirmDelete'))) {
        store.clients = store.clients.filter((x) => x.id !== delId);
        persist();
        renderClientQuickLoad();
        renderHistory();
        showToast(t('deletedOk'));
      }
    });

    // Search & filter in Saved Documents
    if ($('docSearchInput')) $('docSearchInput').addEventListener('input', renderHistory);
    if ($('docFilterType')) $('docFilterType').addEventListener('change', renderHistory);

    // JSON Backup (Pro)
    $('btnExportJson').addEventListener('click', () => {
      if (!IS_PRO) { showToast(t('proLockedMsg')); return; }
      const payload = {
        schemaVersion: 1,
        app: 'FolioBill',
        exportedAt: new Date().toISOString(),
        ...store
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `foliobill-backup-${todayStr(0)}.json`;
      a.click();
      URL.revokeObjectURL(a.href);
    });

    $('inputImportJson').addEventListener('change', (e) => {
      if (!IS_PRO) { showToast(t('proLockedMsg')); e.target.value = ''; return; }
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(reader.result);
          const check = CALC.validateBackupPayload(parsed);
          if (!check.ok) throw new Error(check.reason);
          store = check.data;
          persist();
          syncFormFromDoc();
          renderClientQuickLoad();
          renderHistory();
          renderLedger();
          showToast(t('importedOk'));
        } catch (_) {
          showToast(t('invalidFile'));
        }
      };
      reader.readAsText(file);
      e.target.value = '';
    });

    // Ledger
    $('ledDate').value = todayStr(0);
    $('btnAddEntry').addEventListener('click', () => {
      if (!IS_PRO) return;
      const amount = Number($('ledAmount').value);
      if (!amount || amount <= 0) return;
      store.ledger.unshift({
        id: uid(),
        type: $('ledType').value,
        date: $('ledDate').value || todayStr(0),
        category: $('ledCategory').value || '',
        note: $('ledNote').value || '',
        amount,
        currency: store.current.currency || 'USD'
      });
      $('ledNote').value = '';
      $('ledAmount').value = '';
      persist();
      renderLedger();
      showToast(t('savedOk'));
    });

    $('ledgerTableWrap').addEventListener('click', (e) => {
      const id = e.target.dataset.delLed;
      if (!id) return;
      if (!confirm(t('confirmDelete'))) return;
      store.ledger = store.ledger.filter((r) => r.id !== id);
      persist();
      renderLedger();
      showToast(t('deletedOk'));
    });

    $('btnExportCsv').addEventListener('click', () => {
      if (!IS_PRO) { showToast(t('proLockedMsg')); return; }
      const header = ['Date', 'Type', 'Category', 'Description', 'Amount', 'Currency'];
      const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
      const lines = [header.map(esc).join(',')];
      (store.ledger || []).forEach((r) => {
        lines.push([r.date, r.type, r.category, r.note, r.amount, r.currency || store.current.currency].map(esc).join(','));
      });
      // UTF-8 BOM ensures Excel opens CJK text cleanly
      const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `foliobill-ledger-${todayStr(0)}.csv`;
      a.click();
      URL.revokeObjectURL(a.href);
    });
  }

  initSelectors();
  bindEvents();
  syncFormFromDoc();
  applyTranslations();
  setTimeout(() => applyZoom(0.86), 40);
})();
