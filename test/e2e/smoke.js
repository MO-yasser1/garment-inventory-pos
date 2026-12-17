(async () => {
  const out = [];
  const rec = (step, what, ok, error, detail) => out.push({ step, what, ok: !!ok, error: error || '', detail: detail || '' });
  try {
    await new Promise((r) => setTimeout(r, 600));
    rec('0', 'الصفحة فتحت', !!document.body, document.body ? '' : 'مفيش body', document.title);
    const api = await fetch('/api', { method: 'POST', body: JSON.stringify({ fn: 'login', args: { user: 'محمد', pin: '246810' } }) });
    const j = await api.json();
    rec('1', 'الدخول من داخل المتصفح', j.ok, j.error, j.ok ? 'token ' + j.data.token.slice(0, 8) : '');
    rec('2', 'شاشة الدخول موجودة', !!document.getElementById('uname'), 'مفيش #uname');
  } catch (e) { rec('x', 'خطأ', false, String(e && e.message)); }
  const pre = document.createElement('pre');
  pre.id = 'e2e-result';
  pre.textContent = JSON.stringify(out);
  document.body.appendChild(pre);
})();
