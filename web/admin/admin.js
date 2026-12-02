import { adminSession, api, login, setBusy, showMessage } from '/assets/api.js';

const $ = (id) => document.getElementById(id);
const STORE_KEY = 'dogear:admin-partners';

const partnerStore = {
  all() {
    try { return JSON.parse(localStorage.getItem(STORE_KEY) ?? '[]'); } catch { return []; }
  },
  save(list) {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(list)); } catch { /* storage unavailable */ }
  },
  upsert(partner) {
    const list = this.all().filter((p) => p.id !== partner.id);
    this.save([partner, ...list]);
  },
  addKey(id, lastFour) {
    this.save(this.all().map((p) => (p.id === id ? { ...p, keys: [...(p.keys ?? []), lastFour] } : p)));
  },
};

async function boot() {
  const token = adminSession.get();
  if (!token) { return showLogin(); }

  const me = await api('/v1/me', { token });
  if (!me.ok || me.data.role !== 'ADMIN') {
    adminSession.clear();
    return showLogin(me.ok ? 'Esta conta não tem acesso ao painel.' : '');
  }

  $('admin-email').textContent = me.data.email;
  $('admin-avatar').textContent = (me.data.name || me.data.email)[0].toUpperCase();
  $('login-view').hidden = true;
  $('app-view').hidden = false;
  renderPartners();
}

function showLogin(message = '') {
  $('app-view').hidden = true;
  $('login-view').hidden = false;
  showMessage($('login-message'), message);
}

$('login-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector('button');
  setBusy(button, true, 'Entrando…');
  const res = await login(form.email.value.trim(), form.password.value);
  setBusy(button, false);

  if (!res.token) {
    return showMessage($('login-message'), res.status === 401 || res.status === 400 ? 'E-mail ou senha incorretos.' : res.data?.message);
  }
  adminSession.set(res.token);
  form.reset();
  boot();
});

$('logout').addEventListener('click', () => {
  adminSession.clear();
  showLogin();
});

function renderPartners() {
  const tbody = $('partners');
  const partners = partnerStore.all();
  tbody.replaceChildren();

  if (!partners.length) {
    tbody.innerHTML = '<tr class="empty-row"><td colspan="5">Nenhum parceiro por aqui ainda. Crie o primeiro acima.</td></tr>';
    return;
  }

  for (const partner of partners) {
    const row = document.createElement('tr');
    row.innerHTML = `
      <td><strong></strong><div class="mono"></div></td>
      <td><span class="badge badge-ok"></span></td>
      <td></td>
      <td><div class="keys"></div></td>
      <td style="text-align:right"><button class="btn btn-ghost btn-sm" type="button">Gerar chave</button></td>`;
    row.querySelector('strong').textContent = partner.name;
    row.querySelector('.mono').textContent = partner.id;
    row.querySelector('.badge').textContent = partner.status ?? 'ACTIVE';
    row.children[2].textContent = partner.requestsPerMinute ? `${partner.requestsPerMinute}/min` : '—';

    const keys = row.querySelector('.keys');
    if (partner.keys?.length) {
      for (const lastFour of partner.keys) {
        const chip = document.createElement('span');
        chip.className = 'key-chip';
        chip.textContent = `••••${lastFour}`;
        keys.append(chip);
      }
    } else {
      keys.innerHTML = '<span class="muted">nenhuma</span>';
    }

    row.querySelector('button').addEventListener('click', (event) => issueKey(partner, event.currentTarget));
    tbody.append(row);
  }
}

$('partner-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const message = $('partner-message');
  const body = { name: form.elements.name.value.trim() };
  if (form.elements.requestsPerMinute.value) { body.requestsPerMinute = Number(form.elements.requestsPerMinute.value); }

  if (body.name.length < 2) { return showMessage(message, 'Informe o nome do parceiro (mínimo 2 caracteres).'); }

  const button = form.querySelector('button');
  setBusy(button, true, 'Criando…');
  const res = await api('/v1/admin/partners', { method: 'POST', body, token: adminSession.get() });
  setBusy(button, false);

  if (res.status === 401) { return showLogin('Sua sessão expirou. Entre novamente.'); }
  if (res.status === 409) { return showMessage(message, 'Já existe um parceiro com esse nome.'); }
  if (!res.ok) { return showMessage(message, res.status === 400 ? 'Confira os dados informados.' : res.data?.message); }

  partnerStore.upsert({ ...res.data, keys: [] });
  form.reset();
  showMessage(message, `Parceiro "${res.data.name}" criado.`, 'success');
  renderPartners();
});

async function issueKey(partner, button) {
  setBusy(button, true, 'Gerando…');
  const res = await api(`/v1/admin/partners/${encodeURIComponent(partner.id)}/api-keys`, { method: 'POST', token: adminSession.get() });
  setBusy(button, false);

  if (res.status === 401) { return showLogin('Sua sessão expirou. Entre novamente.'); }
  if (!res.ok) {
    alert(res.status === 404 ? 'Parceiro não encontrado na API.' : res.data?.message ?? 'Erro ao gerar a chave.');
    return;
  }

  partnerStore.addKey(partner.id, res.data.lastFour);
  renderPartners();
  $('key-partner').textContent = partner.name;
  $('key-value').textContent = res.data.apiKey;
  $('copy-key').textContent = 'Copiar';
  $('key-dialog').showModal();
}

$('copy-key').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText($('key-value').textContent);
    $('copy-key').textContent = 'Copiada ✓';
  } catch {
    getSelection().selectAllChildren($('key-value'));
  }
});

$('close-key').addEventListener('click', () => {
  $('key-value').textContent = '';
  $('key-dialog').close();
});
$('key-dialog').addEventListener('cancel', (event) => event.preventDefault());

$('add-existing').addEventListener('click', () => $('existing-dialog').showModal());
$('cancel-existing').addEventListener('click', () => $('existing-dialog').close());
$('existing-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const id = form.elements.id.value.trim();
  const name = form.elements.name.value.trim();
  if (!id || !name) { return; }
  partnerStore.upsert({ id, name, keys: [] });
  form.reset();
  $('existing-dialog').close();
  renderPartners();
});

boot();
