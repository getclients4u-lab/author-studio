// Author Studio — frontend logic. Persists projects in localStorage.

const STORE_KEY = 'author-studio-projects-v1';
let projects = load();
let currentId = null;

// ---- persistence ----
function load() {
  try { return JSON.parse(localStorage.getItem(STORE_KEY)) || {}; }
  catch { return {}; }
}
function save() {
  localStorage.setItem(STORE_KEY, JSON.stringify(projects));
}
function project() {
  return currentId ? projects[currentId] : null;
}

// ---- helpers ----
function $(sel) { return document.querySelector(sel); }
function uid() { return 'p_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
function toast(msg, ok = true) {
  const t = $('#toast');
  t.textContent = msg;
  t.className = 'toast show ' + (ok ? 'ok' : 'err');
  clearTimeout(t._t);
  t._t = setTimeout(() => (t.className = 'toast'), 3000);
}

// ---- tab switching ----
document.querySelectorAll('.tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));
    tab.classList.add('active');
    $('#tab-' + tab.dataset.tab).classList.add('active');
  });
});

// ---- API call ----
async function callGenerate(action, body) {
  const r = await fetch('/api/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, ...body }),
  });
  const data = await r.json();
  if (!r.ok) throw new Error(data.error || ('HTTP ' + r.status));
  return data.text;
}

async function generate(action, extra = {}) {
  const p = project();
  if (!p) { toast('Save a project first', false); throw new Error('no project'); }
  return callGenerate(action, { config: p.config, outline: p.outline || '', chapters: p.chapters || [], ...extra });
}

// ---- project setup ----
function newProject() {
  const id = uid();
  projects[id] = {
    id, name: 'Untitled project', createdAt: Date.now(),
    config: {}, outline: '', chapters: [],
  };
  currentId = id;
  save();
  renderSwitcher();
  fillForm({});
  toast('New project created');
}
function fillForm(cfg = {}) {
  $('#f-title').value = cfg.title || '';
  $('#f-genre').value = cfg.genre || 'Thriller';
  $('#f-type').value = cfg.type || 'fiction';
  $('#f-style').value = cfg.style || 'cinematic';
  $('#f-tone').value = cfg.tone || '';
  $('#f-audience').value = cfg.audience || '';
  $('#f-pov').value = cfg.pov || '';
  $('#f-length').value = cfg.length || '';
  $('#f-premise').value = cfg.premise || '';
}
function readForm() {
  return {
    title: $('#f-title').value.trim(),
    genre: $('#f-genre').value,
    type: $('#f-type').value,
    style: $('#f-style').value,
    tone: $('#f-tone').value.trim(),
    audience: $('#f-audience').value.trim(),
    pov: $('#f-pov').value.trim(),
    length: $('#f-length').value,
    premise: $('#f-premise').value.trim(),
  };
}
function renderSwitcher() {
  const sel = $('#project-switcher');
  sel.innerHTML = '';
  Object.values(projects).forEach(p => {
    const o = document.createElement('option');
    o.value = p.id; o.textContent = p.name;
    sel.appendChild(o);
  });
  sel.value = currentId || '';
}

$('#btn-save-project').addEventListener('click', () => {
  let p = project();
  if (!p) newProject(), (p = project());
  p.config = readForm();
  p.name = p.config.title || 'Untitled project';
  save(); renderSwitcher();
  $('#project-status').textContent = 'Saved ✓';
  toast('Project saved');
});

// ---- one-click "Generate full book" ----
function countChapters(outline) {
  const heads = outline.match(/^#{2,4}\s*(?:chapter|ch\b|\d+[.)])\s*.+$/gim) || [];
  return heads.length >= 3 ? Math.min(heads.length, 15) : 8;
}

async function generateFullBook() {
  const p = project();
  if (!p || !p.config || !p.config.title) { fillForm(p?.config); return toast('Fill in and Save your project first', false); }
  const btn = $('#btn-generate-book');
  const status = $('#gen-status');
  btn.disabled = true; btn.textContent = 'Generating…';
  try {
    // 1. outline
    status.textContent = 'Step 1/2: generating outline…';
    const outline = await generate('outline');
    p.outline = outline; save();
    $('#outline-editor').value = outline;
    // 2. draft chapters (continuity-aware)
    const n = countChapters(outline);
    p.chapters = [];
    for (let i = 0; i < n; i++) {
      status.textContent = `Step 2/2: drafting chapter ${i + 1} of ${n}…`;
      const text = await generate('draft', { chapterTarget: `Chapter ${i + 1}` });
      p.chapters.push({ title: `Chapter ${i + 1}`, text });
      save();
    }
    renderChapters();
    status.textContent = `Done — ${n} chapters drafted ✓`;
    toast('Book generated! Go to Export → EPUB (KDP).');
    document.querySelector('.tab[data-tab="export"]').click();
  } catch (e) {
    status.textContent = '';
    toast('Generation failed: ' + e.message, false);
  } finally {
    btn.disabled = false; btn.textContent = '✨ Generate full book';
  }
}
$('#btn-generate-book').addEventListener('click', generateFullBook);
$('#btn-new').addEventListener('click', newProject);
$('#project-switcher').addEventListener('change', e => {
  currentId = e.target.value;
  const p = project();
  if (p) { fillForm(p.config); $('#outline-editor').value = p.outline || ''; renderChapters(); }
});

// ---- outline ----
$('#btn-outline').addEventListener('click', async () => {
  const btn = $('#btn-outline');
  btn.disabled = true; btn.textContent = 'Generating…';
  $('#outline-status').textContent = 'Working…';
  try {
    const text = await generate('outline');
    $('#outline-editor').value = text;
    if (project()) { project().outline = text; save(); }
    $('#outline-status').textContent = 'Done ✓';
    toast('Outline generated');
  } catch (e) { $('#outline-status').textContent = ''; toast(e.message, false); }
  finally { btn.disabled = false; btn.textContent = 'Generate outline'; }
});
$('#btn-save-outline').addEventListener('click', () => {
  if (!project()) return toast('Save a project first', false);
  project().outline = $('#outline-editor').value; save();
  toast('Outline saved');
});

// ---- draft ----
function renderChapters() {
  const p = project();
  const sel = $('#chapter-select');
  sel.innerHTML = '';
  (p?.chapters || []).forEach((c, i) => {
    const o = document.createElement('option');
    o.value = String(i); o.textContent = c.title || ('Chapter ' + (i + 1));
    sel.appendChild(o);
  });
  if (p?.chapters?.length) {
    sel.value = String(p.chapters.length - 1);
    $('#draft-editor').value = p.chapters[p.chapters.length - 1].text || '';
  } else {
    $('#draft-editor').value = '';
  }
}
$('#chapter-select').addEventListener('change', e => {
  const p = project(); if (!p) return;
  const c = p.chapters[Number(e.target.value)];
  $('#draft-editor').value = c?.text || '';
});

$('#btn-draft').addEventListener('click', async () => {
  const btn = $('#btn-draft');
  btn.disabled = true; btn.textContent = 'Drafting…';
  $('#draft-status').textContent = 'Working…';
  const chapterTarget = $('#chapter-target').value.trim();
  try {
    const text = await generate('draft', { chapterTarget });
    // append as a new chapter
    const p = project();
    p.chapters = p.chapters || [];
    p.chapters.push({ title: chapterTarget || ('Chapter ' + (p.chapters.length + 1)), text });
    save(); renderChapters();
    $('#chapter-target').value = '';
    $('#draft-status').textContent = 'Done ✓';
    toast('Chapter drafted');
  } catch (e) { $('#draft-status').textContent = ''; toast(e.message, false); }
  finally { btn.disabled = false; btn.textContent = 'Draft chapter'; }
});
$('#btn-save-draft').addEventListener('click', () => {
  const p = project(); if (!p) return toast('Save a project first', false);
  const i = Number($('#chapter-select').value);
  if (p.chapters[i]) { p.chapters[i].text = $('#draft-editor').value; save(); toast('Chapter saved'); }
});
$('#btn-delete-chapter').addEventListener('click', () => {
  const p = project(); if (!p) return;
  const i = Number($('#chapter-select').value);
  p.chapters.splice(i, 1); save(); renderChapters(); toast('Chapter deleted');
});

// ---- export ----
const EXPORT_BACKEND = 'https://basement-herein-sisters-industrial.trycloudflare.com';

function buildMarkdown(p) {
  let md = `# ${p.config.title || p.name}\n\n`;
  if (p.config.premise) md += `> ${p.config.premise}\n\n`;
  if (p.outline) md += `## Outline\n\n${p.outline}\n\n`;
  (p.chapters || []).forEach((c, i) => {
    md += `\n\n## ${c.title || ('Chapter ' + (i + 1))}\n\n${c.text || ''}\n`;
  });
  return md;
}

async function exportBook(format) {
  const p = project(); if (!p) { toast('Save a project first', false); return; }
  const btn = document.querySelector(`[data-format="${format}"]`);
  if (btn) btn.disabled = true;
  $('#export-status').textContent = 'Exporting ' + format.toUpperCase() + '…';
  try {
    const r = await fetch(EXPORT_BACKEND + '/export', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ format, title: p.config.title || p.name, markdown: buildMarkdown(p) }),
    });
    if (!r.ok) {
      const e = await r.json().catch(() => ({}));
      throw new Error(e.error || ('HTTP ' + r.status));
    }
    const blob = await r.blob();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = (p.config.title || p.name).replace(/[^a-z0-9]+/gi, '-').toLowerCase() + '.' + format;
    a.click();
    $('#export-status').textContent = 'Exported ✓';
    toast(format.toUpperCase() + ' downloaded');
  } catch (e) {
    $('#export-status').textContent = '';
    toast('Export failed: ' + e.message, false);
  } finally {
    if (btn) btn.disabled = false;
  }
}

$('#btn-export-epub').addEventListener('click', () => exportBook('epub'));
$('#btn-export-docx').addEventListener('click', () => exportBook('docx'));
$('#btn-export-pdf').addEventListener('click', () => exportBook('pdf'));
$('#btn-export-md').addEventListener('click', () => {
  const p = project(); if (!p) return toast('Save a project first', false);
  const blob = new Blob([buildMarkdown(p)], { type: 'text/markdown' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = (p.config.title || p.name).replace(/[^a-z0-9]+/gi, '-').toLowerCase() + '.md';
  a.click();
  toast('Downloaded Markdown');
});

// ---- audiobook ----
$('#btn-audiobook').addEventListener('click', async () => {
  const p = project(); if (!p) return toast('Save a project first', false);
  const chaps = p.chapters || [];
  if (!chaps.length) return toast('No chapters to narrate — draft some first', false);
  const text = chaps.map((c, i) => `${c.title || ('Chapter ' + (i + 1))}. ${c.text || ''}`).join('\n\n');
  const btn = $('#btn-audiobook');
  btn.disabled = true; btn.textContent = 'Generating (slow on CPU)…';
  $('#audiobook-status').textContent = 'Synthesizing narration…';
  try {
    const r = await fetch(EXPORT_BACKEND + '/audiobook', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: p.config.title || p.name, text }),
    });
    if (!r.ok) { const e = await r.json().catch(() => ({})); throw new Error(e.error || ('HTTP ' + r.status)); }
    const blob = await r.blob();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = (p.config.title || p.name).replace(/[^a-z0-9]+/gi, '-').toLowerCase() + '.mp3';
    a.click();
    $('#audiobook-status').textContent = 'Done ✓';
    toast('Audiobook downloaded');
  } catch (e) {
    $('#audiobook-status').textContent = '';
    toast('Audiobook failed: ' + e.message, false);
  } finally {
    btn.disabled = false; btn.textContent = 'Generate audiobook (MP3)';
  }
});

// ---- series ----
async function generateSeries() {
  const title = $('#s-title').value.trim();
  const premise = $('#s-premise').value.trim();
  const count = parseInt($('#s-count').value) || 3;
  const genre = $('#s-genre').value;
  const style = $('#s-style').value;
  if (!title || !premise) return toast('Series title and premise are required', false);

  const btn = $('#btn-generate-series');
  const status = $('#series-status');
  btn.disabled = true; btn.textContent = 'Generating…';
  try {
    status.textContent = 'Step 1/3: generating series plan…';
    const plan = await callGenerate('series-plan', {
      config: { seriesTitle: title, seriesPremise: premise, bookCount: count, genre, type: 'fiction', style },
    });
    const bookTitles = [...plan.matchAll(/^##\s*Book\s*\d+\s*:?\s*(.+)$/gim)].map(m => m[1].trim());

    for (let i = 0; i < count; i++) {
      const bookTitle = bookTitles[i] || ('Book ' + (i + 1));
      status.textContent = `Step 2/3: book ${i + 1} of ${count} — ${bookTitle}…`;

      const id = uid();
      projects[id] = {
        id, name: `${title} — ${bookTitle}`, createdAt: Date.now(),
        series: title, bookNumber: i + 1,
        config: { title: bookTitle, genre, type: 'fiction', style, premise: `${bookTitle} — book ${i + 1} of ${count} in the "${title}" series. ${premise}` },
        outline: '', chapters: [],
      };
      currentId = id;
      save();

      const prior = Object.values(projects)
        .filter(p => p.series === title && p.bookNumber < i + 1 && p.outline)
        .map(p => `Book ${p.bookNumber} (${p.config.title}) outline:\n${p.outline.slice(0, 1500)}`)
        .join('\n\n');
      const seriesContext = `${plan}${prior ? '\n\nPrior books (for continuity):\n' + prior : ''}`;

      const outline = await callGenerate('outline', { config: projects[id].config, seriesContext });
      projects[id].outline = outline; save();

      const n = countChapters(outline);
      projects[id].chapters = [];
      for (let c = 0; c < n; c++) {
        status.textContent = `Step 2/3: book ${i + 1}/${count} — chapter ${c + 1}/${n}…`;
        const text = await callGenerate('draft', {
          config: projects[id].config, seriesContext, outline,
          chapters: projects[id].chapters, chapterTarget: `Chapter ${c + 1}`,
        });
        projects[id].chapters.push({ title: `Chapter ${c + 1}`, text });
        save();
      }
    }

    status.textContent = `Done — ${count} books generated ✓`;
    toast('Series generated! Use the project switcher + Export to download each book.');
    renderSwitcher();
    fillForm(project().config);
    renderChapters();
    document.querySelector('.tab[data-tab="export"]').click();
  } catch (e) {
    status.textContent = '';
    toast('Series generation failed: ' + e.message, false);
  } finally {
    btn.disabled = false; btn.textContent = 'Generate series';
  }
}
$('#btn-generate-series').addEventListener('click', generateSeries);

// ---- init ----
const ids = Object.keys(projects);
if (ids.length) { currentId = ids[0]; fillForm(project().config); $('#outline-editor').value = project().outline || ''; renderChapters(); }
else newProject();
renderSwitcher();
