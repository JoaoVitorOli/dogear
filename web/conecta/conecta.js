const $ = (id) => document.getElementById(id);

const plans = {
  'conecta-20': { name: 'Conecta 20GB', price: 'R$ 49,90/mês' },
  'conecta-50': { name: 'Conecta 50GB + Dogear', price: 'R$ 79,90/mês' },
  'conecta-ilimitado': { name: 'Conecta Ilimitado + Dogear', price: 'R$ 119,90/mês' },
};

const dialog = $('checkout');
const form = $('checkout-form');
const message = $('checkout-message');
let selectedPlan = null;

function notice(text, kind = 'error') {
  message.textContent = text;
  message.className = `notice notice-${kind}`;
  message.hidden = !text;
}

document.querySelectorAll('[data-plan]').forEach((button) => {
  button.addEventListener('click', () => {
    selectedPlan = button.dataset.plan;
    $('summary-name').textContent = plans[selectedPlan].name;
    $('summary-price').textContent = plans[selectedPlan].price;
    form.hidden = false;
    $('checkout-result').hidden = true;
    notice('');
    dialog.showModal();
    form.elements.fullName.focus();
  });
});

dialog.addEventListener('click', (event) => {
  if (event.target.closest('[data-close]') || event.target === dialog) { dialog.close(); }
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const name = form.elements.fullName.value.trim();
  const email = form.elements.email.value.trim();

  if (!name || !email) { return notice('Preencha nome e e-mail.'); }
  if (!form.elements.terms.checked) { return notice('Você precisa aceitar os termos.'); }

  const button = form.querySelector('button[type="submit"]');
  button.disabled = true;
  button.textContent = 'Processando…';

  let res;
  try {
    const http = await fetch('/conecta/api/assinaturas', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name, email, plan: selectedPlan }),
    });
    res = await http.json();
  } catch {
    res = { result: 'network' };
  }

  button.disabled = false;
  button.textContent = 'Confirmar assinatura';

  if (res.result === 'invalid' && !res.dogear) { return notice(res.message ?? 'Confira os dados.'); }
  if (res.result === 'network') { return notice('Não conseguimos processar agora. Tente novamente.'); }

  showResult(res, email);
  form.reset();
});

function showResult(res, email) {
  const view = {
    subscribed: {
      icon: ['ok', '✓'], title: 'Assinatura confirmada!',
      text: `Pedido ${res.orderId}. Seu chip chega em até 3 dias úteis.`,
    },
    granted: {
      icon: ['ok', '✓'], title: 'Assinatura confirmada!',
      text: `Pedido ${res.orderId}. Seu chip chega em até 3 dias úteis.`,
      dogear: ['Seu Dogear foi liberado', `Enviamos para ${email} o link para ativar sua conta Dogear.`],
      cta: true,
    },
    already_active: {
      icon: ['ok', '✓'], title: 'Assinatura confirmada!',
      text: `Pedido ${res.orderId}.`,
      dogear: ['Você já tem Dogear pela Conecta', 'Seu acesso continua ativo. É só entrar no Dogear com seu e-mail.'],
    },
    invalid: {
      icon: ['warn', '!'], title: 'Assinatura confirmada, mas…',
      text: `Pedido ${res.orderId}.`,
      dogear: ['Não conseguimos liberar o Dogear', 'O e-mail informado foi recusado. Fale com o atendimento.'],
    },
    integration_error: {
      icon: ['err', '×'], title: 'Assinatura confirmada, mas…',
      text: `Pedido ${res.orderId}.`,
      dogear: ['Dogear indisponível', 'Houve um problema na nossa integração. Vamos liberar seu acesso em breve.'],
    },
    dogear_unavailable: {
      icon: ['err', '×'], title: 'Assinatura confirmada, mas…',
      text: `Pedido ${res.orderId}.`,
      dogear: ['Dogear indisponível no momento', 'Tentaremos liberar seu acesso novamente em breve.'],
    },
  }[res.result] ?? { icon: ['err', '×'], title: 'Algo deu errado', text: 'Tente novamente mais tarde.' };

  $('result-icon').className = `icon ${view.icon[0]}`;
  $('result-icon').textContent = view.icon[1];
  $('result-title').textContent = view.title;
  $('result-text').textContent = view.text;

  $('result-dogear').hidden = !view.dogear;
  if (view.dogear) {
    $('result-dogear-title').textContent = view.dogear[0];
    $('result-dogear-text').textContent = view.dogear[1];
  }

  $('result-cta').hidden = !view.cta;
  $('result-tech').hidden = !res.dogear;
  $('result-tech').open = false;
  if (res.dogear) {
    $('result-tech-body').textContent = `POST /partners/v1/entitlements → ${res.dogear.status || 'erro de rede'}\n`
      + `externalCustomerId: ${res.externalCustomerId}\n\n${JSON.stringify(res.dogear.body, null, 2)}`;
  }

  form.hidden = true;
  $('checkout-result').hidden = false;
}
