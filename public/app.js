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
  $('#f-author').value = cfg.author || '';
  $('#f-genre').value = cfg.genre || 'Thriller';
  $('#f-type').value = cfg.type || 'fiction';
  $('#f-style').value = cfg.style || 'cinematic';
  $('#f-tone').value = cfg.tone || '';
  $('#f-audience').value = cfg.audience || '';
  $('#f-pov').value = cfg.pov || '';
  $('#f-length').value = cfg.length || '';
  $('#f-premise').value = cfg.premise || '';
  $('#f-bio').value = cfg.bio || '';
}
function readForm() {
  return {
    title: $('#f-title').value.trim(),
    author: $('#f-author').value.trim(),
    genre: $('#f-genre').value,
    type: $('#f-type').value,
    style: $('#f-style').value,
    tone: $('#f-tone').value.trim(),
    audience: $('#f-audience').value.trim(),
    pov: $('#f-pov').value.trim(),
    length: $('#f-length').value,
    premise: $('#f-premise').value.trim(),
    bio: $('#f-bio').value.trim(),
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
    $('#chapter-title-input').value = p.chapters[p.chapters.length - 1].title || '';
  } else {
    $('#draft-editor').value = '';
    $('#chapter-title-input').value = '';
  }
  updateWordCounts();
}
$('#chapter-select').addEventListener('change', e => {
  const p = project(); if (!p) return;
  const c = p.chapters[Number(e.target.value)];
  $('#draft-editor').value = c?.text || '';
  $('#chapter-title-input').value = c?.title || '';
  updateWordCounts();
});

$('#btn-move-up').addEventListener('click', () => moveChapter(-1));
$('#btn-move-down').addEventListener('click', () => moveChapter(1));
$('#draft-editor').addEventListener('input', updateWordCounts);

$('#chapter-title-input').addEventListener('input', () => {
  const p = project(); if (!p) return;
  const i = Number($('#chapter-select').value);
  const c = p.chapters[i]; if (!c) return;
  c.title = $('#chapter-title-input').value.trim();
  const sel = $('#chapter-select');
  if (sel.options[i]) sel.options[i].textContent = c.title || ('Chapter ' + (i + 1));
  save();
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
  // Book body = chapters only. Title/author go in metadata (for epub/docx/pdf);
  // the outline/premise are planning artifacts and are NOT included in the finished book.
  return (p.chapters || []).map((c, i) => `## ${c.title || ('Chapter ' + (i + 1))}\n\n${c.text || ''}`).join('\n\n');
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
      body: JSON.stringify({ format, title: p.config.title || p.name, author: p.config.author || '', markdown: buildMarkdown(p) }),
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
function buildProfessionalMarkdown(p) {
  const title = p.config.title || p.name;
  const author = p.config.author || '';
  const bio = p.config.bio || '';
  const year = new Date().getFullYear();
  let md = '';
  // Front matter: title page + copyright
  md += `# ${title}\n\n`;
  if (author) md += `**${author}**\n\n`;
  md += `Copyright © ${year} ${author || 'the author'}. All rights reserved.\n\n`;
  if (p.config.dedication) md += `## Dedication\n\n${p.config.dedication}\n\n`;
  // Body: chapters
  (p.chapters || []).forEach((c, i) => {
    md += `\n# ${c.title || ('Chapter ' + (i + 1))}\n\n${c.text || ''}\n`;
  });
  // Back matter: about the author
  if (author) md += `\n# About the Author\n\n${bio || (author + ' is the author of ' + title + '.')}\n`;
  return md;
}

$('#btn-format-book').addEventListener('click', async () => {
  const p = project(); if (!p) return toast('Save a project first', false);
  const status = $('#format-status');
  status.textContent = 'Formatting & exporting EPUB…';
  try {
    const r = await fetch(EXPORT_BACKEND + '/export', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ format: 'epub', title: p.config.title || p.name, author: p.config.author || '', markdown: buildProfessionalMarkdown(p) }),
    });
    if (!r.ok) { const e = await r.json().catch(() => ({})); throw new Error(e.error || ('HTTP ' + r.status)); }
    const blob = await r.blob();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = (p.config.title || p.name).replace(/[^a-z0-9]+/gi, '-').toLowerCase() + '-formatted.epub';
    a.click();
    status.textContent = 'Formatted EPUB downloaded ✓';
    toast('Professionally formatted book exported');
  } catch (e) { status.textContent = ''; toast('Format failed: ' + e.message, false); }
});

$('#btn-export-md').addEventListener('click', () => {
  const p = project(); if (!p) return toast('Save a project first', false);
  const full = `# ${p.config.title || p.name}\n\n${buildMarkdown(p)}`;
  const blob = new Blob([full], { type: 'text/markdown' });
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

// ---- import (re-ingest EPUB) ----
function markdownToChapters(md) {
  md = md.replace(/^---\n[\s\S]*?\n---\n?/, '');  // strip YAML frontmatter
  // try H2 first (pandoc standard), then fall back to H1 / H3
  let parts = md.split(/^##\s+/m);
  if (parts.length <= 1) parts = md.split(/^#\s+/m);
  if (parts.length <= 1) parts = md.split(/^###\s+/m);
  const chapters = [];
  for (let i = 1; i < parts.length; i++) {
    const lines = parts[i].split('\n');
    const title = lines[0].replace(/\{.*?\}/g, '').trim();
    const text = lines.slice(1).join('\n')
      .replace(/^:::\s*\{.*?\}\s*$/gm, '')
      .replace(/^\[\]\{#.*?\}\s*$/gm, '')
      .trim();
    if (title || text) chapters.push({ title: title || ('Chapter ' + (chapters.length + 1)), text });
  }
  return chapters;
}

async function importEpub(file) {
  const status = $('#import-status');
  status.textContent = 'Ingesting ' + file.name + '…';
  try {
    const buf = await file.arrayBuffer();
    const r = await fetch(EXPORT_BACKEND + '/ingest', {
      method: 'POST',
      headers: { 'Content-Type': 'application/epub+zip' },
      body: buf,
    });
    const data = await r.json();
    if (!r.ok) throw new Error(data.error || ('HTTP ' + r.status));
    const chapters = markdownToChapters(data.markdown);
    if (!chapters.length) throw new Error('No chapters detected — the file may not be a valid .epub, or it uses an unsupported structure. (Ingested ' + data.markdown.length + ' chars of text.)');
    const id = uid();
    const name = file.name.replace(/\.epub$/i, '') || 'Imported book';
    projects[id] = { id, name, createdAt: Date.now(), config: { title: name, author: '' }, outline: '', chapters };
    currentId = id;
    save(); renderSwitcher(); renderChapters();
    status.textContent = `Imported ${chapters.length} chapters ✓`;
    toast('Book imported — edit chapters, then re-export');
    document.querySelector('.tab[data-tab="draft"]').click();
  } catch (e) {
    status.textContent = '';
    toast('Import failed: ' + e.message, false);
  }
}
$('#import-file').addEventListener('change', e => {
  const f = e.target.files && e.target.files[0];
  if (f) importEpub(f);
  e.target.value = '';
});

// ---- add chapter ----
$('#btn-add-chapter').addEventListener('click', () => {
  const p = project(); if (!p) return toast('Save a project first', false);
  p.chapters = p.chapters || [];
  p.chapters.push({ title: 'Chapter ' + (p.chapters.length + 1), text: '' });
  save(); renderChapters();
  $('#draft-editor').focus();
  toast('Chapter added');
});

// ---- transform chapter (humanize / revise) ----
async function transformChapter(action) {
  const p = project(); if (!p) return toast('Save a project first', false);
  const i = Number($('#chapter-select').value);
  const c = p.chapters[i]; if (!c || !c.text) return toast('No chapter text to transform', false);
  const btn = $(action === 'humanize' ? '#btn-humanize' : '#btn-revise');
  const orig = btn.textContent;
  btn.disabled = true; btn.textContent = 'Working…';
  try {
    const text = await generate(action, { text: c.text });
    c.text = text; save();
    $('#draft-editor').value = text;
    toast((action === 'humanize' ? 'Humanized' : 'Revised') + ' chapter');
  } catch (e) { toast('Failed: ' + e.message, false); }
  finally { btn.disabled = false; btn.textContent = orig; }
}
$('#btn-humanize').addEventListener('click', () => transformChapter('humanize'));
$('#btn-revise').addEventListener('click', () => transformChapter('revise'));

// ---- format chapter (KDP) ----
$('#btn-format-chapter').addEventListener('click', async () => {
  const p = project(); if (!p) return toast('Save a project first', false);
  const i = Number($('#chapter-select').value);
  const c = p.chapters[i]; if (!c || !c.text) return toast('No chapter text to format', false);
  const btn = $('#btn-format-chapter');
  btn.disabled = true; btn.textContent = 'Formatting…';
  try {
    const text = await generate('format-chapter', { text: c.text });
    c.text = text; save();
    $('#draft-editor').value = text;
    toast('Chapter formatted (scene breaks + dialogue)');
  } catch (e) { toast('Failed: ' + e.message, false); }
  finally { btn.disabled = false; btn.textContent = 'Format chapter (KDP)'; }
});

$('#btn-extend-chapter').addEventListener('click', async () => {
  const p = project(); if (!p) return toast('Save a project first', false);
  const i = Number($('#chapter-select').value);
  const c = p.chapters[i]; if (!c) return toast('Select a chapter first', false);
  const btn = $('#btn-extend-chapter');
  btn.disabled = true; btn.textContent = 'Extending…';
  try {
    const more = await generate('extend-chapter', { text: c.text || '' });
    c.text = (c.text ? c.text.trim() : '') + '\n\n' + more.trim();
    save();
    $('#draft-editor').value = c.text;
    toast('Chapter extended');
  } catch (e) { toast('Failed: ' + e.message, false); }
  finally { btn.disabled = false; btn.textContent = 'Extend chapter'; }
});

$('#btn-redesign-chapter').addEventListener('click', () => {
  const p = project(); if (!p) return toast('Save a project first', false);
  const i = Number($('#chapter-select').value);
  const c = p.chapters[i]; if (!c || !c.text) return toast('No chapter to redesign', false);
  let t = c.text.trim();
  // ornamental scene breaks -> fleuron (classic book design)
  t = t.replace(/^\s*(\*{3,}|\u2014{3,}|-{3,}|\* \* \*)\s*$/gm, '\n\u2767  \u2042  \u2767\n');
  c.text = t; save();
  $('#draft-editor').value = t;
  toast('Chapter redesigned (ornamental scene breaks)');
});

$('#btn-format-all').addEventListener('click', async () => {
  const p = project(); if (!p) return toast('Save a project first', false);
  const chaps = p.chapters || [];
  if (!chaps.length) return toast('No chapters to format', false);
  const btn = $('#btn-format-all');
  const status = $('#draft-status');
  btn.disabled = true; btn.textContent = 'Formatting all…';
  try {
    for (let i = 0; i < chaps.length; i++) {
      if (!chaps[i].text) continue;
      status.textContent = `Formatting chapter ${i + 1} of ${chaps.length}…`;
      chaps[i].text = await generate('format-chapter', { text: chaps[i].text });
      save();
    }
    renderChapters();
    status.textContent = `Done — ${chaps.length} chapters formatted ✓`;
    toast('All chapters formatted');
  } catch (e) { status.textContent = ''; toast('Failed: ' + e.message, false); }
  finally { btn.disabled = false; btn.textContent = 'Format all chapters'; }
});

// ---- insert image into chapter ----
$('#image-file').addEventListener('change', e => {
  const f = e.target.files && e.target.files[0];
  if (!f) return;
  const p = project();
  if (!p) { toast('Save a project first', false); e.target.value = ''; return; }
  const i = Number($('#chapter-select').value);
  const c = p.chapters[i];
  if (!c) { toast('Select a chapter first', false); e.target.value = ''; return; }
  const reader = new FileReader();
  reader.onload = () => {
    const dataUri = reader.result;
    c.text = (c.text || '') + '\n\n![' + (f.name.replace(/\.[^.]+$/, '')) + '](' + dataUri + ')\n';
    save();
    $('#draft-editor').value = c.text;
    toast('Image inserted (end of chapter)');
  };
  reader.readAsDataURL(f);
  e.target.value = '';
});

// ---- cover (graphic designer) ----
const GENRE_PALETTES = {
  'Thriller': { bg: '#0d0d0d', accent: '#c0392b', text: '#f5f5f5', sub: '#cccccc' },
  'Horror': { bg: '#0a0000', accent: '#7a0c0c', text: '#e8e8e8', sub: '#999999' },
  'Romantic Comedy': { bg: '#f6dde3', accent: '#b71c4a', text: '#3a1c2b', sub: '#7a4a5a' },
  'Fantasy': { bg: '#241a3d', accent: '#c9a227', text: '#f0e6d2', sub: '#b8a98a' },
  'Literary Fiction': { bg: '#f7f4ef', accent: '#8a6d3b', text: '#1a1a1a', sub: '#555555' },
  'Memoir': { bg: '#f0e8da', accent: '#8a6d3b', text: '#2a2418', sub: '#66604f' },
  'Self-Help': { bg: '#1a4f8b', accent: '#f0b429', text: '#ffffff', sub: '#cfe0f5' },
  'Business': { bg: '#0f2d4a', accent: '#2ea3f2', text: '#ffffff', sub: '#b8d4ec' },
  'Nonfiction': { bg: '#123a5a', accent: '#2ea3f2', text: '#ffffff', sub: '#b8d4ec' },
};

function escapeXML(s) { return String(s).replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c])); }

function wordCount(t) { return (t || '').trim().split(/\s+/).filter(Boolean).length; }

function updateWordCounts() {
  const p = project();
  const total = (p?.chapters || []).reduce((s, c) => s + wordCount(c.text), 0);
  const i = Number($('#chapter-select').value);
  const cur = p?.chapters?.[i];
  $('#chapter-word-count').textContent = cur ? wordCount(cur.text) : 0;
  $('#total-word-count').textContent = total;
}

function moveChapter(dir) {
  const p = project(); if (!p) return;
  const i = Number($('#chapter-select').value);
  const j = i + dir;
  if (j < 0 || j >= (p.chapters || []).length) return;
  const arr = p.chapters;
  [arr[i], arr[j]] = [arr[j], arr[i]];
  save(); renderChapters();
  $('#chapter-select').value = String(j);
  const c = arr[j];
  $('#draft-editor').value = c.text || '';
  $('#chapter-title-input').value = c.title || '';
  updateWordCounts();
}

function generateCoverSVG() {
  const p = project(); if (!p) return toast('Save a project first', false);
  const title = p.config.title || p.name;
  const author = p.config.author || '';
  const genre = p.config.genre || 'Thriller';
  const pal = GENRE_PALETTES[genre] || GENRE_PALETTES['Thriller'];
  const W = 1600, H = 1000;
  const fs = title.length > 30 ? 64 : (title.length > 15 ? 80 : 96);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <rect width="${W}" height="${H}" fill="${pal.bg}"/>
  <rect x="0" y="${H - 14}" width="${W}" height="14" fill="${pal.accent}"/>
  <rect x="${W / 2 - 120}" y="${H * 0.30}" width="240" height="6" fill="${pal.accent}"/>
  <text x="${W / 2}" y="${H * 0.47}" text-anchor="middle" fill="${pal.text}" font-family="Georgia, 'Times New Roman', serif" font-size="${fs}" font-weight="bold">${escapeXML(title)}</text>
  <text x="${W / 2}" y="${H * 0.47 + fs * 0.8}" text-anchor="middle" fill="${pal.sub}" font-family="Helvetica, Arial, sans-serif" font-size="26" letter-spacing="8">${escapeXML(genre.toUpperCase())}</text>
  <text x="${W / 2}" y="${H * 0.85}" text-anchor="middle" fill="${pal.text}" font-family="Georgia, 'Times New Roman', serif" font-size="34">${escapeXML(author)}</text>
</svg>`;
  const blob = new Blob([svg], { type: 'image/svg+xml' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = (title || 'cover').replace(/[^a-z0-9]+/gi, '-').toLowerCase() + '-cover.svg';
  a.click();
  toast('Cover downloaded (SVG)');
}

$('#btn-cover-brief').addEventListener('click', async () => {
  const p = project(); if (!p || !p.config || !p.config.title) return toast('Fill in and save your project first', false);
  const btn = $('#btn-cover-brief');
  btn.disabled = true; btn.textContent = 'Generating…';
  $('#cover-status').textContent = 'Generating brief…';
  try {
    const brief = await generate('cover-brief');
    $('#cover-brief-editor').value = brief;
    $('#cover-status').textContent = 'Done ✓';
    toast('Cover brief generated');
  } catch (e) { $('#cover-status').textContent = ''; toast('Failed: ' + e.message, false); }
  finally { btn.disabled = false; btn.textContent = 'Generate cover brief'; }
});
$('#btn-cover-svg').addEventListener('click', generateCoverSVG);

// ---- init ----
const ids = Object.keys(projects);
if (ids.length) { currentId = ids[0]; fillForm(project().config); $('#outline-editor').value = project().outline || ''; renderChapters(); }
else newProject();
renderSwitcher();
