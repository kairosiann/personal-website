// Night mode: the same projects as a small shell. Reads projects.json like the notebook does.
(() => {
  const $ = (id) => document.getElementById(id);
  const night = $('night'), out = $('out'), input = $('cmd'), ghost = $('ghost'), screen = $('screen');
  const isNight = () => document.documentElement.dataset.mode === 'night';
  const SHELVES = ['games', 'tools', 'other'];

  let projects = [], bySlug = new Map(), booted = false, ready = false, loaded = null, shown = '';
  const past = [];
  let hIdx = 0;

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const urlOf = (p, file) => `/playground/projects/${encodeURIComponent(p.slug)}/${file.split('/').map(encodeURIComponent).join('/')}`;
  const fileName = (file) => file.split('/').pop();
  const short = (iso) => new Date(iso + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: '2-digit' });
  const long = (iso) => new Date(iso + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  const kindOf = (p) => (p.kind === 'game' || p.kind === 'tool' ? p.kind : 'other');
  const link = (cmd, label) => `<button class="link" data-run="${esc(cmd)}">${esc(label || cmd)}</button>`;
  const slugOfHash = () => decodeURIComponent(location.hash.replace(/^#\/?/, ''));

  const print = (html) => { const el = document.createElement('div'); el.innerHTML = html; out.appendChild(el); return el; };
  const line = (html, cls) => print(`<p class="${cls || ''}">${html}</p>`);
  const echo = (cmd) => print(`<p class="prompt-line"><span class="ps1"><span class="path">~/playground</span><span class="arrow">›</span></span>${esc(cmd)}</p>`);
  const scrollDown = () => requestAnimationFrame(() => { screen.scrollTop = screen.scrollHeight; });

  const find = (q) => {
    if (!q) return null;
    q = q.toLowerCase();
    return bySlug.get(q) || projects.find((p) => p.slug.startsWith(q)) || projects.find((p) => p.name.toLowerCase().includes(q));
  };
  const formatOf = (p) => {
    if (p.download && p.download === p.run && /\.html$/.test(p.download)) return 'single HTML file';
    return p.download ? fileName(p.download) : '';
  };

  const lsRows = (list) => list.map((p) => `<div class="ls"><span class="kind">${esc(p.kind)}</span>${link('open ' + p.slug, p.slug)}<span class="blurb">${esc(p.blurb)}</span><span class="date">${short(p.date)}</span></div>`).join('');

  const card = (p) => {
    const meta = [p.kind, long(p.date), formatOf(p)].filter(Boolean).map(esc).join(' · ');
    const h = p.height ? ` style="--stage-h:${Number(p.height)}px"` : '';
    const actions = [
      p.run ? `<a class="btn btn-ghost" href="${esc(urlOf(p, p.run))}" target="_blank" rel="noopener">Open full screen</a>` : '',
      p.download ? `<a class="btn ${p.run ? 'btn-ghost' : 'btn-primary'}" href="${esc(urlOf(p, p.download))}" download="${esc(fileName(p.download))}">Download</a>` : '',
      p.source ? `<a class="btn btn-ghost" href="${esc(p.source)}" target="_blank" rel="noopener">Source</a>` : ''
    ].join('');
    print(`<article class="card${p.run ? '' : ' card-text'}" aria-label="${esc(p.name)}">
      ${p.run ? `<iframe src="${esc(urlOf(p, p.run))}?view=night" title="${esc(p.name)}, running here"${h}></iframe>` : ''}
      <div class="card-body">
        <span class="card-meta">${meta}</span>
        <h2>${esc(p.name)}</h2>
        <p>${esc(p.lede)}</p>
        ${p.why && p.why.length ? `<ul>${p.why.map((w) => `<li>${esc(w)}</li>`).join('')}</ul>` : ''}
        <div class="card-actions">${actions}</div>
      </div>
    </article>`);
    shown = p.slug;
    window.history.replaceState(null, '', `#${p.slug}`);
  };

  const COMMANDS = {
    help: { args: '', desc: 'show this', run: () => {
      print(`<div class="help">${Object.entries(COMMANDS).filter(([, c]) => !c.hidden).map(([k, c]) => `<span>${link(k + (c.args ? ' ' : ''), k)}${c.args ? ' <span class="faint">' + esc(c.args) + '</span>' : ''}</span><span class="dim">${c.desc}</span>`).join('')}</div>`);
    } },
    ls: { args: '[games|tools|other]', desc: 'list everything, or one shelf', run: (a) => {
      const shelf = (a[0] || '').toLowerCase().replace(/s$/, '');
      const list = shelf ? projects.filter((p) => kindOf(p) === shelf) : projects;
      if (!list.length) return line(a[0] ? `ls: nothing in “${esc(a[0])}”. Try ${link('ls')}.` : 'ls: nothing here yet.', 'err');
      print(lsRows(list));
      line(`${list.length} item${list.length === 1 ? '' : 's'} · click a name, or type ${link('open ', 'open')} <span class="faint">name</span>`, 'faint');
    } },
    open: { args: '<name>', desc: 'run it here, with notes', run: (a) => {
      if (!a[0]) return line(`open: which one? ${link('ls')} shows names.`, 'err');
      const p = find(a.join(' '));
      if (!p) return line(`open: no project called “${esc(a.join(' '))}”. Try ${link('ls')}.`, 'err');
      card(p);
      if (p.download) line(`tip: ${link('get ' + p.slug)} downloads it`, 'faint');
    } },
    get: { args: '<name>', desc: 'download it', run: (a) => {
      const p = find(a.join(' '));
      if (!p) return line(`get: no project called “${esc(a.join(' '))}”.`, 'err');
      if (!p.download) return line(`get: ${esc(p.slug)} has nothing to download.${p.source ? ` Its source is at <a href="${esc(p.source)}" target="_blank" rel="noopener">${esc(p.source)}</a>.` : ''}`, 'err');
      const el = document.createElement('a');
      el.href = urlOf(p, p.download); el.download = fileName(p.download);
      document.body.appendChild(el); el.click(); el.remove();
      line(`→ saving <span class="b">${esc(fileName(p.download))}</span>`);
    } },
    random: { args: '', desc: 'open something at random', run: () => {
      const p = projects[Math.floor(Math.random() * projects.length)];
      line(`→ <span class="b">${esc(p.slug)}</span>`, 'dim');
      COMMANDS.open.run([p.slug]);
    } },
    new: { args: '', desc: 'the most recent thing', run: () => COMMANDS.open.run([projects[0].slug]) },
    day: { args: '', desc: 'switch to the notebook', run: () => window.pgMode.set('day') },
    whoami: { args: '', desc: 'who made this', run: () => {
      line('Ryan H. Kim. These are small things I made for myself.');
      line('More at <a href="/">ryanhwangkim.com</a>.', 'dim');
    } },
    clear: { args: '', desc: 'clear the screen', run: () => { out.innerHTML = ''; } },
    cd: { hidden: true, run: (a) => {
      if (!a[0] || a[0] === '~' || a[0] === '..') { line('→ heading home…', 'dim'); setTimeout(() => { location.href = '/'; }, 400); }
      else line(`cd: this shell only has one room. Try ${link('ls')}.`, 'err');
    } },
    exit: { hidden: true, run: () => COMMANDS.cd.run(['~']) }
  };
  COMMANDS.cat = { hidden: true, run: (a) => COMMANDS.open.run(a) };
  COMMANDS.run = { hidden: true, run: (a) => COMMANDS.open.run(a) };
  COMMANDS.light = { hidden: true, run: COMMANDS.day.run };

  const canFocus = () => window.matchMedia('(hover: hover)').matches;
  const exec = (raw, fromClick) => {
    const cmd = raw.trim();
    echo(cmd);
    if (cmd) past.push(cmd);
    hIdx = past.length;
    if (cmd) {
      const [name, ...args] = cmd.split(/\s+/);
      const c = COMMANDS[name.toLowerCase()];
      if (c) c.run(args);
      else if (find(cmd)) COMMANDS.open.run([cmd]);
      else line(`${esc(name)}: not a command here. Type ${link('help')}.`, 'err');
    }
    scrollDown();
    if ((!fromClick || canFocus()) && isNight()) input.focus({ preventScroll: true });
  };

  // ---------- completion ----------
  const complete = (v) => {
    const m = v.match(/^(\S*)(\s+)?(.*)$/);
    if (!m) return null;
    const [, head, space, rest] = m;
    if (!space) {
      const names = Object.keys(COMMANDS).filter((k) => !COMMANDS[k].hidden && k.startsWith(head.toLowerCase()) && k !== head);
      return head && names.length ? names[0] + (COMMANDS[names[0]].args ? ' ' : '') : null;
    }
    if (['open', 'get', 'run', 'cat'].includes(head)) {
      const p = projects.find((x) => x.slug.startsWith(rest.toLowerCase()) && x.slug !== rest);
      return p ? `${head} ${p.slug}` : null;
    }
    if (head === 'ls') {
      const s = SHELVES.find((x) => x.startsWith(rest) && x !== rest);
      return s ? `ls ${s}` : null;
    }
    return null;
  };
  const paintGhost = () => {
    const v = input.value, c = v ? complete(v) : null;
    ghost.innerHTML = c && c.startsWith(v) ? `<span class="typed">${esc(v)}</span>${esc(c.slice(v.length))}` : '';
  };

  input.addEventListener('input', paintGhost);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); const v = input.value; input.value = ''; paintGhost(); exec(v); }
    else if (e.key === 'Tab' || (e.key === 'ArrowRight' && input.selectionStart === input.value.length && ghost.textContent)) {
      const c = complete(input.value);
      if (c) { e.preventDefault(); input.value = c; paintGhost(); }
      else if (e.key === 'Tab' && input.value) e.preventDefault();
    } else if (e.key === 'ArrowUp') {
      if (!past.length) return;
      e.preventDefault(); hIdx = Math.max(0, hIdx - 1); input.value = past[hIdx]; paintGhost();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault(); hIdx = Math.min(past.length, hIdx + 1); input.value = past[hIdx] || ''; paintGhost();
    } else if (e.key === 'l' && e.ctrlKey) {
      e.preventDefault(); out.innerHTML = '';
    }
  });

  night.addEventListener('click', (e) => {
    const t = e.target.closest('[data-run]');
    if (t) {
      const cmd = t.dataset.run;
      if (cmd.endsWith(' ')) { input.value = cmd; paintGhost(); input.focus(); return; }
      exec(cmd, true);
      return;
    }
    if (e.target.closest('.screen') && !e.target.closest('a, button, iframe, .card') && !window.getSelection().toString()) input.focus({ preventScroll: true });
  });

  // ---------- switching ----------
  // Hidden iframes keep running, so park them while the notebook is showing.
  const park = () => out.querySelectorAll('iframe[src]').forEach((f) => { f.dataset.src = f.getAttribute('src'); f.removeAttribute('src'); });
  const unpark = () => out.querySelectorAll('iframe[data-src]').forEach((f) => { f.setAttribute('src', f.dataset.src); delete f.dataset.src; });

  const load = () => loaded || (loaded = fetch('/playground/projects.json')
    .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then((data) => {
      projects = data.slice().sort((a, b) => b.date.localeCompare(a.date));
      bySlug = new Map(projects.map((p) => [p.slug, p]));
    }));

  const show = () => {
    unpark();
    if (isNight()) document.title = 'Playground — Ryan H. Kim';
    if (!booted) {
      booted = true;
      line('rk/sh 0.2 · small things I made for myself', 'dim');
      load().then(() => {
        const p = find(slugOfHash());
        exec(p ? `open ${p.slug}` : 'ls', true);
        line(`type ${link('help')}, or click any name`, 'faint');
        ready = true;
      }).catch(() => line('could not load the project list. try refreshing.', 'err'));
      return;
    }
    if (!ready) return;
    const p = find(slugOfHash());
    if (p && p.slug !== shown) exec(`open ${p.slug}`, true);
    else if (isNight() && canFocus() && !document.querySelector('#mode-switch:focus-visible')) input.focus({ preventScroll: true });
  };

  // both views fill in as soon as the slider is grabbed
  document.addEventListener('pgpreview', show);
  document.addEventListener('pgmode', (e) => (e.detail === 'night' ? show() : park()));
  if (isNight()) show();
})();
