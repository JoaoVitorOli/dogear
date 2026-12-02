// Small client for the Dogear API, shared by the reader site and the admin console.

export function createSession(key) {
  return {
    get() {
      try { return localStorage.getItem(key) ?? ''; } catch { return ''; }
    },
    set(token) {
      try { localStorage.setItem(key, token); } catch { /* storage unavailable */ }
    },
    clear() {
      try { localStorage.removeItem(key); } catch { /* storage unavailable */ }
    },
  };
}

export const readerSession = createSession('dogear:reader-token');
export const adminSession = createSession('dogear:admin-token');

export async function api(path, { method = 'GET', body, token } = {}) {
  const headers = {};
  if (body !== undefined) { headers['content-type'] = 'application/json'; }
  if (token) { headers.authorization = `Bearer ${token}`; }

  try {
    const res = await fetch(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = text; }
    return { ok: res.ok, status: res.status, data };
  } catch {
    return { ok: false, status: 0, data: { message: 'Não foi possível conectar ao servidor.' } };
  }
}

export async function login(email, password) {
  const res = await api('/v1/auth/login', { method: 'POST', body: { email, password } });
  if (!res.ok) { return { ...res, token: '' }; }
  return { ...res, token: res.data.accessToken };
}

export function setBusy(button, busy, label) {
  if (busy) {
    button.dataset.label = button.textContent;
    button.textContent = label ?? 'Aguarde…';
  } else if (button.dataset.label) {
    button.textContent = button.dataset.label;
  }
  button.disabled = busy;
}

export function showMessage(el, text, kind = 'error') {
  el.textContent = text;
  el.className = `notice notice-${kind}`;
  el.hidden = !text;
}
