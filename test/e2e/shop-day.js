/* eslint-disable */
/**
 * Drives the real UI in a real browser against the real Worker and real SQLite.
 * Every step clicks what a cashier clicks and then checks the database through
 * the same /api the screen uses, so "what the screen says" and "what the DB
 * holds" are compared, not assumed.
 */
(async () => {
  const out = [];
  const rec = (step, what, ok, error, detail) => {
    out.push({ step, what, ok: !!ok, error: ok ? '' : String(error || 'failed'), detail: detail || '' });
  };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const $ = (id) => document.getElementById(id);
  const q = (sel) => document.querySelector(sel);
  const byText = (tag, text) => Array.from(document.querySelectorAll(tag)).find((e) => (e.textContent || '').includes(text));
  const pi = (txt) => Math.round(Number(String(txt || '').replace(/[^\d.\-]/g, '')) * 100);
  const set = (id, v) => { const e = $(id); if (!e) throw new Error('مفيش خانة #' + id); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); };
  const clickId = (id) => { const e = $(id); if (!e) throw new Error('مفيش زر #' + id); e.click(); };
  const clickText = (tag, text) => { const e = byText(tag, text); if (!e) throw new Error('مفيش زر فيه "' + text + '"'); e.click(); };
  const waitFor = async (fn, ms = 8000) => {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) { try { const v = fn(); if (v) return v; } catch (e) {} await sleep(60); }
    return null;
  };
  const sent = [];
  const realFetch = window.fetch.bind(window);
  window.fetch = function (u, o) {
    try { if (String(u).indexOf('/api') >= 0 && o && o.body) sent.push(JSON.parse(o.body)); } catch (e) {}
    return realFetch(u, o);
  };
  const lastBody = (fn) => { const b = sent.filter((x) => x.fn === fn).pop(); return b ? JSON.stringify(b.args) : ''; };
  const api = async (fn, args) => {
    const r = await fetch('/api', { method: 'POST', body: JSON.stringify({ fn, token: S.token, args: args || {} }) });
    return r.json();
  };
  const ok = async (fn, args) => { const r = await api(fn, args); if (!r.ok) throw new Error(fn + ': ' + r.error); return r.data; };
  const drawer = async () => (await ok('getCashClose', { opening: 300000 }));
  let physical = 300000; // الدرج بالحساب اليدوي (بالقروش)
  let nextInv = 1;

  try {
    // ---------------- S0: أول دخول بكود مؤقت ----------------
    await waitFor(() => $('uname'));
    set('uname', 'منى');
    set('pin', '314159');
    clickId('loginBtn');
    const pinScreen = await waitFor(() => $('np'));
    rec('S0', 'الدخول بكود مؤقت بيطلب تغيير الكود', !!pinScreen, 'مفيش شاشة تغيير الكود');
    if (pinScreen) {
      set('op', '314159'); set('np', '753951'); set('np2', '753951');
      clickId('pinBtn');
      const home = await waitFor(() => $('hUser') && $('hUser').textContent.indexOf('منى') >= 0);
      rec('S0b', 'بعد تغيير الكود الشاشة الرئيسية فتحت', !!home, 'الرئيسية مافتحتش');
    }
    // خروج ودخول المالك
    await ok('logout').catch(() => {});
    S.token = ''; S.user = null; S.boot = null;
    viewLogin();
    await sleep(150);
    set('uname', 'محمد'); set('pin', '246810'); clickId('loginBtn');
    const owner = await waitFor(() => S.boot && S.user && S.user.role === 'owner');
    rec('S1', 'دخول المالك', !!owner, 'المالك مادخلش');

    // ---------------- S2: بيع كاش ----------------
    viewSale(false);
    await waitFor(() => $('q'));
    set('q', 'TS100');
    $('q').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await waitFor(() => S.cart.length === 1);
    set('q', 'TS100');
    $('q').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await waitFor(() => S.cart.length === 2);
    set('pm', 'كاش');
    clickId('saveSale');
    await waitFor(() => $('confBtn'));
    const revTotal = pi($('total').textContent);
    clickId('confBtn');
    const done = await waitFor(() => S.lastSale);
    S.firstInv = done && done.invoice;
    rec('S2', 'بيع كاش 2 × 250', !!done && done.invoice === nextInv++ && done.total === 50000,
      'فاتورة ' + (done && done.invoice) + ' إجمالي ' + (done && done.total), 'شاشة: ' + (revTotal / 100).toFixed(2));
    physical += 50000;

    // ---------------- S3: بيع آجل بمقدم ----------------
    viewSale(false);
    await waitFor(() => $('q'));
    set('q', 'PN200'); $('q').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await waitFor(() => S.cart.length === 1);
    clickId('pmode_credit');
    await sleep(80);
    set('pm', 'كاش');
    set('paid', '200');
    set('cname', 'سمير'); set('cphone', '01098765432');
    clickId('saveSale');
    await waitFor(() => $('confBtn'));
    clickId('confBtn');
    const credit = await waitFor(() => S.lastSale && S.lastSale.invoice === nextInv && S.lastSale);
    if (credit) nextInv++;
    S.creditInv = credit && credit.invoice;
    rec('S3', 'بيع آجل 550 بمقدم 200', !!credit && credit.remaining === 35000, 'متبقي ' + (credit && credit.remaining) + ' | ' + ($('revMsg') ? $('revMsg').textContent : ''));
    physical += 20000;

    // ---------------- S4: خصم ----------------
    viewSale(false);
    await waitFor(() => $('q'));
    set('q', 'JK300'); $('q').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await waitFor(() => S.cart.length === 1);
    set('pm', 'كاش');
    // خصم 100 على السطر من شاشة السلة
    S.cart[0].discount = 10000; renderCart();
    clickId('saveSale');
    await waitFor(() => $('confBtn'));
    clickId('confBtn');
    const disc = await waitFor(() => S.lastSale && S.lastSale.invoice === nextInv && S.lastSale);
    if (disc) nextInv++;
    S.discInv = disc && disc.invoice;
    rec('S4', 'خصم 100 على 1,100', !!disc && disc.total === 100000, 'إجمالي ' + (disc && disc.total) + ' | ' + ($('revMsg') ? $('revMsg').textContent : ''));
    physical += 100000;

    // ---------------- S5: مرتجع نقدي ----------------
    viewReturn(S.firstInv);
    await waitFor(() => $('rq0'));
    set('rq0', '1');
    set('rtype', 'استرجاع فلوس');
    $('rtype').dispatchEvent(new Event('change', { bubbles: true }));
    set('rreason', 'مقاس غلط');
    await sleep(80);
    if ($('rmeth')) set('rmeth', 'كاش');
    clickId('retBtn');
    const ret1 = await waitFor(() => /تم تسجيل المرتجع/.test($('main').textContent));
    const inv1 = await ok('lookupInvoice', { invoice: S.firstInv });
    rec('S5', 'مرتجع نقدي 250 على فاتورة 1', !!ret1 && inv1.lines[0].returned === 1, 'مرتجع ' + inv1.lines[0].returned);
    physical -= 25000;

    // ---------------- S6: استبدال ----------------
    viewReturn(S.discInv);
    await waitFor(() => $('rq0'));
    set('rq0', '1');
    set('rtype', 'استبدال');
    $('rtype').dispatchEvent(new Event('change', { bubbles: true }));
    set('rreason', 'غيّر رأيه');
    clickId('retBtn');
    const ret2 = await waitFor(() => /تم تسجيل المرتجع/.test($('main').textContent));
    const inv3 = await ok('lookupInvoice', { invoice: S.discInv });
    rec('S6', 'استبدال: المرتجع اتسجل بقيمته', !!ret2 && inv3.lines[0].returned === 1, 'مرتجع ' + inv3.lines[0].returned);
    // الشاشة بتطلب تسجيل البيع الجديد يدويًا — نسجّله زي ما بتقول
    const screenSaid = /سجّل الصنف الجديد/.test($('main').textContent);
    viewSale(false);
    await waitFor(() => $('q'));
    set('q', 'TS100'); $('q').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await waitFor(() => S.cart.length === 1);
    set('pm', 'كاش');
    clickId('saveSale');
    await waitFor(() => $('confBtn'));
    clickId('confBtn');
    const exSale = await waitFor(() => S.lastSale && S.lastSale.invoice === nextInv && S.lastSale);
    if (exSale) nextInv++;
    // العميل ما دفعش حاجة كاش: رجّع قطعة بـ 1,000 وخد قطعة بـ 250، فالمحل دفع له 750 كاش.
    // النظام بيسجل مردود 1,000 + بيع كاش 250 = صافي 750، وده مطابق للدرج.
    physical -= 75000;
    const afterEx = await drawer();
    rec('S6b', 'الدرج بعد الاستبدال يطابق الحساب اليدوي',
      afterEx.expected === physical,
      'البرنامج متوقع ' + (afterEx.expected / 100) + ' والدرج الفعلي ' + (physical / 100),
      'الشاشة قالت: ' + (screenSaid ? 'سجّل البيع الجديد كفاتورة' : 'حاجة تانية') + ' | فرق ' + ((afterEx.expected - physical) / 100));

    // ---------------- S7: إلغاء ----------------
    viewEditInvoice(S.creditInv);
    await waitFor(() => $('cancelBtn'));
    clickId('cancelBtn');
    await waitFor(() => $('askInp'));
    set('askInp', 'العميل غيّر رأيه');
    const askBtn = await waitFor(() => q('[onclick="askDone()"]'));
    if (!askBtn) throw new Error('مفيش زر تأكيد الإلغاء');
    askBtn.click();
    const cancelled = await waitFor(() => /اتلغت الفاتورة/.test($('main').textContent));
    const inv2 = await ok('lookupInvoice', { invoice: S.creditInv });
    rec('S7', 'إلغاء فاتورة آجل ورد المقدم', !!cancelled && inv2.state === 'ملغاة', 'حالة ' + inv2.state);
    physical -= 20000;

    // ---------------- S8: بيع آجل + دفعة ----------------
    viewSale(false);
    await waitFor(() => $('q'));
    set('q', 'TS102'); $('q').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await waitFor(() => S.cart.length === 1);
    clickId('pmode_credit');
    await sleep(80);
    set('pm', 'كاش');
    set('paid', '50'); set('cname', 'هند'); set('cphone', '01011112222');
    clickId('saveSale');
    await waitFor(() => $('confBtn'));
    clickId('confBtn');
    await waitFor(() => S.lastSale && S.lastSale.invoice === nextInv);
    nextInv++;
    physical += 5000;
    viewDebtors();
    await waitFor(() => $('cq'));
    set('cq', 'هند');
    await sleep(400);
    const payAllBtn = await waitFor(() => byText('button', 'ادفع حسابه كله'));
    if (!payAllBtn) throw new Error('مفيش زر دفع الحساب');
    payAllBtn.click();
    await waitFor(() => $('pamt'));
    set('pamt', '150');
    set('pmeth', 'كاش');
    await sleep(80);
    clickId('payBtn');
    const paidDone = await waitFor(() => /اتسجلت|تم/.test($('main').textContent) || !$('payBtn'));
    const debts = await ok('listDebtors', {});
    const hind = debts.customers.filter((c) => c.name === 'هند')[0];
    rec('S8', 'دفعة 150 على حساب هند', !!hind && hind.total === 5000, 'باقي ' + (hind && hind.total));
    physical += 15000;

    // ---------------- S9: شراء من مورد ----------------
    viewBuy();
    await waitFor(() => $('bprod'));
    set('bprod', 'PN200');
    await sleep(250);
    set('bqty', '5'); set('bcost', '300');
    set('bsup', 'مورد النور');
    clickId('bm_part');
    await sleep(80);
    set('bpaid', '1000');
    set('bmeth', 'كاش');
    clickId('buyBtn');
    await waitFor(() => /اتسجل|تم/.test($('main').textContent) || !$('buyBtn'));
    const sup = await ok('listSuppliers', {});
    const s1 = sup.items.filter((x) => x.name === 'مورد النور')[0];
    rec('S9', 'شراء 5 × 300 بدفع 1000 جنيه', !!s1 && s1.owed === 50000,
      'مستحق ' + (s1 && s1.owed), 'الطلب اللي الشاشة بعتته: ' + lastBody('addPurchase'));
    physical -= 100000; // الكاشير دفع 1,000 جنيه فعلًا

    // ---------------- S9b: نفس الشراء بالطلب الصح (إثبات إن الحساب سليم) ----------------
    const before = await drawer();
    const apiBuy = await ok('addPurchase', {
      reqId: 'e2e-buy-0001', code: 'PN200', qty: 5, cost: 30000, supplier: 'مورد النور',
      payMode: 'part', paidNow: 100000, method: 'كاش', note: '',
    });
    const afterBuy = await drawer();
    rec('S9b', 'لما الواجهة تبعت المدفوع بالمليم، الحساب بيظبط',
      afterBuy.supplierCash - before.supplierCash === 100000,
      'الفرق في الدرج ' + ((afterBuy.supplierCash - before.supplierCash) / 100) + ' جنيه بدل 1000',
      'الإجمالي ' + (apiBuy.total / 100) + ' | المدفوع 1000 | المستحق ' + (apiBuy.owedToSupplier / 100));
    physical -= 100000;

    // ---------------- S10: دفعة مورد ----------------
    const supBefore = (await ok('listSuppliers', {})).items.filter((x) => x.name === 'مورد النور')[0].owed;
    viewSuppliers();
    await waitFor(() => /مورد النور/.test($('main').textContent));
    const paySup = await waitFor(() => byText('button', 'دفع'));
    if (!paySup) throw new Error('مفيش زر دفع للمورد');
    paySup.click();
    await waitFor(() => $('spamt'));
    set('spamt', '500'); set('spm', 'كاش');
    clickId('spBtn');
    await waitFor(() => !$('spBtn'));
    const sup2 = await ok('listSuppliers', {});
    const s2 = sup2.items.filter((x) => x.name === 'مورد النور')[0];
    rec('S10', 'دفعة 500 للمورد بتنزل من رصيده', !!s2 && supBefore - s2.owed === 50000,
      'الرصيد قبل ' + (supBefore / 100) + ' وبعد ' + (s2 && s2.owed / 100), 'المفروض ينزل 500');
    physical -= 50000;

    // ---------------- S11: جرد ----------------
    viewCount();
    await waitFor(() => $('cq3'));
    set('cq3', 'JK300');
    const hit = await waitFor(() => $('cres') && $('cres').querySelector('[onclick]'));
    if (!hit) throw new Error('مفيش نتيجة بحث في الجرد');
    hit.click();
    await sleep(150);
    const countInput = $('clist') ? $('clist').querySelector('input') : null;
    if (countInput) { countInput.value = '1'; countInput.dispatchEvent(new Event('input', { bubbles: true })); }
    if ($('creason')) set('creason', 'فرق جرد');
    clickId('countBtn');
    await waitFor(() => /اتسجل|تم|صنف/.test($('main').textContent) || !$('countBtn'));
    const inv = await ok('listInventory', {});
    const jk = inv.items.filter((x) => x.code === 'JK300')[0];
    rec('S11', 'جرد JK300 = 1', jk && jk.avail === 1, 'مخزون ' + (jk && jk.avail));

    // ---------------- S12: مصروف ----------------
    viewExpense();
    await waitFor(() => $('ecat'));
    set('ecat', 'كهربا');
    set('eamt', '50');
    set('emeth', 'كاش');
    clickId('expBtn');
    await waitFor(() => /اتسجل|تم/.test($('main').textContent) || !$('expBtn'));
    await sleep(300);
    const close1 = await drawer();
    rec('S12', 'مصروف 50 كاش', close1.cashExpenses === 5000, 'مصروفات ' + close1.cashExpenses);
    physical -= 5000;

    // ---------------- S13: قفل الدرج ----------------
    const close2 = await drawer();
    rec('S13', 'قفل الدرج يطابق الحساب اليدوي', close2.expected === physical,
      'البرنامج ' + (close2.expected / 100) + ' | اليدوي ' + (physical / 100),
      'مبيعات كاش ' + (close2.cashSales / 100) + ' | دفعات ' + (close2.cashPayments / 100) + ' | مردود ' + (close2.cashRefunds / 100) + ' | موردين ' + (close2.supplierCash / 100));

    // ---------------- S14: التقارير ----------------
    viewSummary();
    const kpis = await waitFor(() => /عدد الفواتير/.test($('main').textContent) && $('main').textContent);
    const dash = await ok('getDashboard', { preset: 'today' });
    const shown = $('main').textContent.replace(/[,\s]/g, '');
    const invoicesKpi = dash.kpis.find((k) => k.label === 'عدد الفواتير');
    const countShown = new RegExp('عددالفواتير' + invoicesKpi.value + '(?![\\d.])').test(shown);
    rec('S14', 'لوحة التقارير: العدد بيظهر عدد مش فلوس', !!kpis && countShown,
      'متوقع ' + invoicesKpi.value + ' في الشاشة | ' + shown.slice(0, 160), 'kind=' + invoicesKpi.kind);

    // ---------------- S15: إيصال 80 مم ----------------
    const saleReceipt = S.lastSale;
    window.print = function () {};
    printSale();
    const btn80 = await waitFor(() => byText('button', '80'));
    if (!btn80) throw new Error('مفيش زر طباعة 80 مم');
    btn80.click();
    await sleep(250);
    const pg = ($('pgstyle') ? $('pgstyle').textContent : '');
    const area = ($('printArea') ? $('printArea').innerHTML : '');
    rec('S15', 'إيصال 80 مم: قاعدة @page صح', /80mm/.test(pg) && !/80mm\s+auto/.test(pg), 'قاعدة الصفحة: ' + pg, pg);
    rec('S15b', 'الإيصال فيه الإجمالي الصح', area.includes(money(saleReceipt.total)), 'الإيصال مش فيه ' + money(saleReceipt.total));
    rec('S15c', 'الإيصال فيه رقم الفاتورة والتاريخ', area.includes(String(saleReceipt.invoice)) && /\d{4}/.test(area));
  } catch (e) {
    rec('X', 'خطأ غير متوقع', false, (e && e.message) + ' | ' + (e && e.stack ? e.stack.split('\n')[1] : ''));
  }
  const pre = document.createElement('pre');
  pre.id = 'e2e-result';
  pre.textContent = JSON.stringify(out);
  document.body.appendChild(pre);
})();
