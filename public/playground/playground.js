// Playground: a notebook of small projects. The sidebar search box drops results as you type.
// Entries live in projects.json. To add one, follow playground-kit/ADD_PROJECT.md in the repo.

(() => {
  const GROUPS = [{ kind: 'game', title: 'Games' }, { kind: 'tool', title: 'Tools' }, { kind: 'other', title: 'Other' }];
  const RECENT_KEY = 'pg-recent';
  const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  const phone = window.matchMedia('(max-width: 760px)');
  const $ = (id) => document.getElementById(id);
  const listEl = $('list'), noteEl = $('note'), input = $('q'), drop = $('drop'), results = $('drop-results'), toastEl = $('toast');

  let projects = [], bySlug = new Map(), rows = [], active = 0, toastTimer = 0;

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const urlOf = (p, file) => `/playground/projects/${encodeURIComponent(p.slug)}/${file.split('/').map(encodeURIComponent).join('/')}`;
  const fileName = (file) => file.split('/').pop();
  const dateShort = (iso) => new Date(iso + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: '2-digit' });
  const dateLong = (iso) => new Date(iso + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  const readRecent = () => { try { return JSON.parse(localStorage.getItem(RECENT_KEY) || '[]').filter((s) => bySlug.has(s)); } catch (e) { return []; } };
  const pushRecent = (slug) => { try { localStorage.setItem(RECENT_KEY, JSON.stringify([slug, ...readRecent().filter((s) => s !== slug)].slice(0, 5))); } catch (e) {} };

  const toast = (html) => {
    toastEl.innerHTML = html; toastEl.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2600);
  };

  const download = (p) => {
    if (!p.download) return;
    const a = document.createElement('a');
    a.href = urlOf(p, p.download); a.download = fileName(p.download);
    document.body.appendChild(a); a.click(); a.remove();
    toast(`Downloading <code>${esc(fileName(p.download))}</code>`);
  };

  // ---------- sidebar + note ----------
  const kindOf = (p) => (GROUPS.some((g) => g.kind === p.kind) ? p.kind : 'other');
  const renderList = (current) => {
    listEl.innerHTML = GROUPS.map((g) => {
      const items = projects.filter((p) => kindOf(p) === g.kind);
      if (!items.length) return '';
      return `<nav class="group" aria-label="${g.title}"><h2 class="group-title">${g.title}</h2>${items.map((p) => `<a class="item" href="#${p.slug}" ${p.slug === current ? 'aria-current="page"' : ''}><span class="item-disc" aria-hidden="true">${esc(p.name[0])}</span><span class="item-text"><span class="item-name">${esc(p.name)}</span><span class="item-sub"><span class="item-date">${dateShort(p.date)}</span>${esc(p.blurb)}</span></span></a>`).join('')}</nav>`;
    }).join('');
  };
  const formatOf = (p) => {
    if (p.download && p.download === p.run && /\.html$/.test(p.download)) return 'single HTML file';
    return p.download ? fileName(p.download) : '';
  };
  const renderNote = (p) => {
    const meta = [`Made ${dateLong(p.date)}`, p.kind, formatOf(p)].filter(Boolean).map(esc).join(' · ');
    const stageStyle = p.height ? ` style="--stage-h:${Number(p.height)}px"` : '';
    const actions = [
      p.run ? `<a class="btn btn-ghost" href="${esc(urlOf(p, p.run))}" target="_blank" rel="noopener">Open full screen</a>` : '',
      p.download ? `<a class="btn ${p.run ? 'btn-ghost' : 'btn-primary'}" href="${esc(urlOf(p, p.download))}" download="${esc(fileName(p.download))}">Download</a>` : '',
      p.source ? `<a class="btn btn-ghost" href="${esc(p.source)}" target="_blank" rel="noopener">Source</a>` : ''
    ].join('');
    noteEl.innerHTML = `
      <a class="note-back" href="#">‹ Playground</a>
      <p class="note-meta">${meta}</p>
      <h2 class="note-title" tabindex="-1">${esc(p.name)}</h2>
      <p class="note-lede">${esc(p.lede)}</p>
      ${p.run ? `<div class="stage"><iframe src="${esc(urlOf(p, p.run))}" title="${esc(p.name)}, running here"${stageStyle}></iframe></div>` : ''}
      <div class="actions">${actions}</div>
      <div class="note-more">
        ${p.why && p.why.length ? `<section><h3>why</h3><ul>${p.why.map((w) => `<li>${esc(w)}</li>`).join('')}</ul></section>` : ''}
        ${p.how ? `<section><h3>how</h3><p class="note-how">${esc(p.how)}</p></section>` : ''}
      </div>`;
    noteEl.scrollTop = 0;
  };
  const isNight = () => document.documentElement.dataset.mode === 'night';
  const sliding = () => 'sliding' in document.documentElement.dataset;
  let filled = false; // is the note showing something?
  const route = () => {
    if (isNight() && !sliding()) { noteEl.innerHTML = ''; filled = false; return; } // the terminal is showing; don't run a hidden copy
    filled = true;
    const slug = decodeURIComponent(location.hash.replace(/^#\/?/, ''));
    let p = bySlug.get(slug);
    if (!p && !phone.matches) p = projects[0];
    document.body.classList.toggle('viewing', Boolean(p && slug));
    renderList(p && p.slug);
    document.title = p ? `${p.name} — Playground` : 'Playground — Ryan H. Kim';
    if (p) { renderNote(p); if (slug) pushRecent(p.slug); }
    else window.scrollTo(0, 0);
  };
  const openProject = (p) => {
    if (location.hash === `#${p.slug}`) route(); else location.hash = p.slug;
    requestAnimationFrame(() => { const h = noteEl.querySelector('.note-title'); if (h) h.focus({ preventScroll: true }); });
  };

  // ---------- matching ----------
  const match = (text, q) => {
    const t = text.toLowerCase(), i = t.indexOf(q);
    if (i !== -1) return { score: 100 - i + (i === 0 || /[\s\-.]/.test(t[i - 1]) ? 40 : 0) + (i === 0 ? 20 : 0), marks: [[i, i + q.length]] };
    const marks = []; let from = 0;
    for (const ch of q) {
      if (ch === ' ') continue;
      const j = t.indexOf(ch, from);
      if (j === -1) return null;
      const last = marks[marks.length - 1];
      if (last && last[1] === j) last[1] = j + 1; else marks.push([j, j + 1]);
      from = j + 1;
    }
    return { score: 40 - marks.length * 4, marks };
  };
  const highlight = (text, marks) => {
    if (!marks || !marks.length) return esc(text);
    let out = '', at = 0;
    for (const [a, b] of marks) { out += esc(text.slice(at, a)) + `<mark>${esc(text.slice(a, b))}</mark>`; at = b; }
    return out + esc(text.slice(at));
  };
  const rank = (q) => projects.map((p) => {
    const n = match(p.name, q), s = match(p.slug, q), b = p.blurb.toLowerCase().includes(q) ? { score: 10 } : null;
    const best = [n, s && { score: s.score - 5 }, b].filter(Boolean).sort((x, y) => y.score - x.score)[0];
    return best ? { p, score: best.score, marks: n ? n.marks : null } : null;
  }).filter(Boolean).sort((x, y) => y.score - x.score);

  // ---------- rows ----------
  const projectRow = (p, marks) => ({
    html: `<span class="pal-icon" aria-hidden="true">${esc(p.name[0])}</span><span class="pal-text"><span class="pal-name">${highlight(p.name, marks)}</span><span class="pal-sub">${esc(p.blurb)}</span></span><span class="pal-badge">${esc(p.kind)}</span><span class="pal-hint" aria-hidden="true">↵</span>`,
    label: `${p.name}, ${p.kind}. ${p.blurb}`,
    run: (mod) => (mod && p.download ? download(p) : openProject(p))
  });
  const commandRow = (cmd, sub, run, hint) => ({
    html: `<span class="pal-icon pal-icon-cmd" aria-hidden="true">›</span><span class="pal-text"><span class="pal-name pal-name-cmd">${esc(cmd)}</span><span class="pal-sub">${esc(sub)}</span></span><span class="pal-hint" aria-hidden="true">${hint || '↵'}</span>`,
    label: `${cmd}: ${sub}`, run
  });
  const COMMANDS = [
    { cmd: 'random', sub: 'open something at random', run: () => openProject(projects[Math.floor(Math.random() * projects.length)]) },
    { cmd: 'newest', sub: 'what I made most recently', run: () => openProject(projects[0]) },
    { cmd: 'night', sub: 'switch to the terminal', run: () => window.pgMode && window.pgMode.set('night') },
    { cmd: 'home', sub: 'back to ryanhwangkim.com', run: () => { location.href = '/'; } }
  ];
  const getRows = (p) => commandRow(`get ${p.slug}`, `download ${fileName(p.download)}`, () => download(p), 'download');

  const buildRows = (raw) => {
    const out = [], head = (t) => out.push({ heading: t });
    let q = raw.trim().toLowerCase();
    if (!q) {
      const recent = readRecent().slice(0, 3).map((s) => bySlug.get(s));
      head(recent.length ? 'Recent' : 'Newest');
      (recent.length ? recent : projects.slice(0, 3)).forEach((p) => out.push(projectRow(p)));
      head('Try');
      COMMANDS.forEach((c) => out.push(commandRow(c.cmd, c.sub, c.run)));
      return out;
    }
    const cmdOnly = q.startsWith('>');
    if (cmdOnly) q = q.slice(1).trim();
    const get = q.match(/^(?:get|download|dl)\b\s*(.*)$/);
    if (get) {
      const hits = (get[1] ? rank(get[1]) : projects.map((p) => ({ p }))).filter(({ p }) => p.download);
      head('Download');
      hits.forEach(({ p }) => out.push(getRows(p)));
      if (!hits.length) out.push({ empty: `Nothing called “${get[1]}”.` });
      return out;
    }
    const hits = cmdOnly ? [] : rank(q);
    if (hits.length) { head('Projects'); hits.forEach(({ p, marks }) => out.push(projectRow(p, marks))); }
    const cmds = COMMANDS.filter((c) => !q || c.cmd.startsWith(q) || (q.length > 1 && c.sub.includes(q)));
    const topGet = hits.length && hits[0].p.download ? hits[0].p : null;
    if (cmds.length || topGet) head('Commands');
    cmds.forEach((c) => out.push(commandRow(c.cmd, c.sub, c.run)));
    if (cmdOnly && !q) out.push(commandRow('get …', 'type a name to download it', () => { input.value = '>get '; refresh(); }));
    if (topGet) out.push(getRows(topGet));
    if (!out.length) out.push({ empty: `Nothing matches “${raw.trim()}”. Try random.` });
    return out;
  };

  const pickable = () => rows.filter((r) => r.run);
  const syncActive = (scroll) => {
    results.querySelectorAll('.pal-row').forEach((el) => el.setAttribute('aria-selected', String(Number(el.dataset.i) === active)));
    const el = $(`opt-${active}`);
    if (el) { input.setAttribute('aria-activedescendant', el.id); if (scroll) el.scrollIntoView({ block: 'nearest' }); }
    else input.removeAttribute('aria-activedescendant');
  };
  const refresh = () => {
    rows = buildRows(input.value);
    active = Math.min(active, Math.max(0, pickable().length - 1));
    let n = -1;
    results.innerHTML = rows.map((r) => {
      if (r.heading) return `<div class="pal-group" role="presentation">${esc(r.heading)}</div>`;
      if (r.empty) return `<div class="pal-empty" role="presentation">${esc(r.empty)}</div>`;
      n += 1;
      return `<div class="pal-row" role="option" id="opt-${n}" data-i="${n}" aria-selected="${n === active}" aria-label="${esc(r.label)}">${r.html}</div>`;
    }).join('');
    syncActive(false);
  };
  const placeDrop = () => { const s = input.closest('.search'); drop.style.top = `${s.offsetTop + s.offsetHeight + 6}px`; };
  const openDrop = () => { if (!projects.length) return; if (drop.hidden) { active = 0; placeDrop(); drop.hidden = false; input.setAttribute('aria-expanded', 'true'); } refresh(); };
  const closeDrop = () => { drop.hidden = true; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); };
  const runActive = (mod) => {
    const r = pickable()[active];
    if (!r) return;
    closeDrop(); input.value = ''; input.blur();
    r.run(mod);
  };

  // ---------- events ----------
  input.addEventListener('focus', openDrop);
  input.addEventListener('input', () => { active = 0; openDrop(); });
  input.addEventListener('keydown', (e) => {
    const count = pickable().length;
    if (e.key === 'ArrowDown' || (e.ctrlKey && e.key === 'n')) { e.preventDefault(); if (drop.hidden) openDrop(); else { active = count ? (active + 1) % count : 0; syncActive(true); } }
    else if (e.key === 'ArrowUp' || (e.ctrlKey && e.key === 'p')) { e.preventDefault(); active = count ? (active - 1 + count) % count : 0; syncActive(true); }
    else if (e.key === 'Enter') { e.preventDefault(); runActive(e.metaKey || e.ctrlKey); }
    else if (e.key === 'Escape') { e.preventDefault(); if (input.value) { input.value = ''; refresh(); } else { closeDrop(); input.blur(); } }
  });
  results.addEventListener('mousedown', (e) => e.preventDefault()); // keep focus in the box
  results.addEventListener('mousemove', (e) => { const el = e.target.closest('.pal-row'); if (el && Number(el.dataset.i) !== active) { active = Number(el.dataset.i); syncActive(false); } });
  results.addEventListener('click', (e) => { const el = e.target.closest('.pal-row'); if (el) { active = Number(el.dataset.i); runActive(e.metaKey || e.ctrlKey); } });
  input.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== input) closeDrop(); }, 0));

  document.addEventListener('keydown', (e) => {
    if (isNight()) return;
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (document.activeElement === input) { closeDrop(); input.blur(); } else { if (phone.matches && document.body.classList.contains('viewing')) location.hash = ''; input.focus(); input.select(); }
      return;
    }
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName) || document.activeElement.isContentEditable;
    if (e.key === '/' && !typing) { e.preventDefault(); input.focus(); }
  });
  noteEl.addEventListener('click', (e) => {
    const b = e.target.closest('[data-download]');
    if (b) download(bySlug.get(b.dataset.download));
  });
  window.addEventListener('hashchange', route);
  document.addEventListener('pgpreview', () => { closeDrop(); if (projects.length && !filled) route(); });
  document.addEventListener('pgmode', (e) => { if (projects.length && (e.detail === 'night' || !filled)) route(); });
  phone.addEventListener('change', route);
  if (!isMac) {
    document.querySelectorAll('[data-shortcut]').forEach((el) => { el.textContent = 'Ctrl K'; });
    document.querySelectorAll('[data-mod]').forEach((el) => { el.textContent = 'Ctrl'; });
  }

  fetch('/playground/projects.json')
    .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then((data) => {
      projects = data.slice().sort((a, b) => b.date.localeCompare(a.date));
      bySlug = new Map(projects.map((p) => [p.slug, p]));
      route();
    })
    .catch(() => { noteEl.innerHTML = '<p class="note-empty">Couldn’t load the project list. Try refreshing.</p>'; });
})();
