// Floating bar that links the three simulated sites. Not part of any "real" site.
(() => {
  const here = location.pathname;
  const links = [
    { href: '/', label: 'Dogear', active: !here.startsWith('/admin') && !here.startsWith('/conecta') },
    { href: '/conecta', label: 'Conecta (parceiro)', active: here.startsWith('/conecta') },
    { href: '/admin', label: 'Dogear Admin', active: here.startsWith('/admin') },
    { href: '/docs', label: 'Swagger', external: true },
  ];

  const style = document.createElement('style');
  style.textContent = `
    .devbar { position: fixed; left: 50%; bottom: 12px; transform: translateX(-50%); z-index: 9999;
      display: flex; align-items: center; gap: 2px; padding: 4px; max-width: calc(100vw - 24px); overflow-x: auto;
      background: rgba(20, 20, 22, .92); color: #e8e6e1; border-radius: 999px; backdrop-filter: blur(8px);
      font: 500 12px/1 ui-sans-serif, system-ui, sans-serif; box-shadow: 0 6px 24px rgba(0,0,0,.25); }
    .devbar span.tag { padding: 6px 10px; color: #f4b860; letter-spacing: .06em; text-transform: uppercase; font-size: 10px; white-space: nowrap; }
    .devbar a { color: inherit; text-decoration: none; padding: 7px 12px; border-radius: 999px; white-space: nowrap; }
    .devbar a:hover { background: rgba(255,255,255,.1); }
    .devbar a.on { background: #e8e6e1; color: #141416; }
    .devbar .dot { width: 8px; height: 8px; border-radius: 50%; background: #777; margin: 0 8px 0 4px; flex: none; }
    .devbar .dot.ok { background: #4ade80; } .devbar .dot.err { background: #f87171; }
  `;
  document.head.append(style);

  const bar = document.createElement('nav');
  bar.className = 'devbar';
  bar.setAttribute('aria-label', 'Navegação da simulação');
  bar.innerHTML = '<span class="tag">Simulação</span>';
  for (const link of links) {
    const a = document.createElement('a');
    a.href = link.href;
    a.textContent = link.label;
    if (link.active) { a.className = 'on'; }
    if (link.external) { a.target = '_blank'; a.rel = 'noopener'; }
    bar.append(a);
  }
  const dot = document.createElement('span');
  dot.className = 'dot';
  dot.title = 'API: verificando…';
  bar.append(dot);
  document.body.append(bar);

  fetch('/health').then((res) => {
    dot.className = `dot ${res.ok ? 'ok' : 'err'}`;
    dot.title = res.ok ? 'API online' : `API respondeu ${res.status}`;
  }).catch(() => {
    dot.className = 'dot err';
    dot.title = 'API offline';
  });
})();
