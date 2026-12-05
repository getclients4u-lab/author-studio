// Vercel serverless function — Author Studio generation proxy.
// POST { action, config, outline, chapters, text, targetStyle, chapterTarget, language }
//   -> calls DeepSeek -> { text }
//
// Env vars (set in Vercel project settings):
//   DEEPSEEK_API_KEY   (required)
//   DEEPSEEK_BASE_URL  (default https://api.deepseek.com)
//   DEEPSEEK_MODEL     (default deepseek-chat)

const BASE_URL = process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com';
const MODEL = process.env.DEEPSEEK_MODEL || 'deepseek-chat';

function systemPrompt() {
  return [
    'You are a professional author and editor.',
    'Always follow the active genre profile and style preset.',
    'Maintain continuity, preserve established voice, and avoid generic AI phrasing.',
    'Write with clarity, emotional depth, and narrative momentum.',
  ].join(' ');
}

function buildMessages(action, body = {}) {
  const config = body.config || {};
  const type = config.type || 'fiction';
  const genre = config.genre || '';
  const tone = config.tone || '';
  const style = config.style || 'cinematic';
  const audience = config.audience || '';
  const pov = config.pov || '';

  const context = [
    genre ? `Genre: ${genre}` : '',
    `Type: ${type}`,
    tone ? `Tone: ${tone}` : '',
    `Style preset: ${style}`,
    audience ? `Target audience: ${audience}` : '',
    pov ? `POV: ${pov}` : '',
  ].filter(Boolean).join('\n');

  const parts = [];
  switch (action) {
    case 'outline': {
      parts.push(`Project config:\n${context}`);
      if (config.title) parts.push(`Working title: ${config.title}`);
      if (config.premise) parts.push(`Premise / core idea: ${config.premise}`);
      if (body.seriesContext) parts.push(`Series context:\n${body.seriesContext}`);
      parts.push(type === 'nonfiction'
        ? 'Generate a structured NONFICTION outline with: thesis, audience transformation goal, framework, section breakdown, examples/case studies, exercises, and key takeaways. Use markdown headings (##, ###).'
        : 'Generate a structured FICTION outline with: premise, themes, character roster, act structure, chapter-by-chapter summaries, emotional arcs, and (if relevant) twist planning. Use markdown headings (##, ###).');
      break;
    }
    case 'draft': {
      parts.push(`Project config:\n${context}`);
      if (body.seriesContext) parts.push(`Series context:\n${body.seriesContext}`);
      if (body.outline) parts.push(`Outline:\n${body.outline}`);
      if (body.chapters && body.chapters.length) {
        parts.push('Prior chapters (for continuity):\n' +
          body.chapters.map((c, i) => `--- Chapter ${i + 1} ---\n${c}`).join('\n\n'));
      }
      parts.push(body.chapterTarget
        ? `Draft the chapter/section titled: "${body.chapterTarget}".`
        : 'Draft the next chapter/section.');
      parts.push('Maintain continuity, follow the genre profile and style preset, keep character voice consistent, and end with a hook where appropriate to the genre.');
      break;
    }
    case 'extend-chapter': {
      parts.push(`Project config:\n${context}`);
      if (body.outline) parts.push(`Outline:\n${body.outline}`);
      parts.push(`Current chapter so far:\n${body.text || ''}`);
      parts.push('Continue this chapter. Write the next 400-800 words that naturally extend the scene/story, maintaining voice, continuity, and pacing. End at a natural beat (or a cliffhanger if appropriate to the genre). Return ONLY the new continuation text — do NOT repeat the existing text.');
      break;
    }
    case 'format-chapter': {
      parts.push('Reformat the following chapter text professionally for a published book (KDP-ready).');
      parts.push('Rules: separate paragraphs with a blank line; mark scene changes with a centered "* * *" on its own line; start a new paragraph for each new speaker in dialogue; use proper typographic quotation marks; remove stray markdown artifacts or formatting noise; do NOT rewrite the story or change wording — only fix formatting/paragraphing/scene breaks.');
      parts.push('Return ONLY the formatted text.\n\n' + (body.text || ''));
      break;
    }
    case 'cover-brief': {
      parts.push(`Book title: ${config.title || ''}`);
      parts.push(`Author: ${config.author || ''}`);
      parts.push(`Genre: ${genre}${tone ? ', Tone: ' + tone : ''}`);
      parts.push('Act as a senior book-cover designer. Produce a professional cover design brief with: 1) one-sentence concept, 2) typography recommendation (max 2 typefaces, specific style), 3) color palette (2-3 hex codes + emotional rationale), 4) composition/layout with visual hierarchy, 5) imagery description, 6) genre-appropriate notes. Keep it concise markdown.');
      break;
    }
    case 'series-plan': {
      parts.push(`Series title: ${config.seriesTitle || ''}`);
      parts.push(`Series premise / through-line: ${config.seriesPremise || ''}`);
      parts.push(`Number of books: ${config.bookCount || 3}`);
      parts.push(`Genre: ${genre}, Type: ${type}, Style: ${style}${tone ? ', Tone: ' + tone : ''}`);
      parts.push('Create a book SERIES plan. For each book, output "## Book N: <Title>" followed by a one-paragraph premise and one line on how it advances the series arc. Finish with a "## Series through-line" paragraph. Output markdown only.');
      break;
    }
    case 'revise':
      parts.push('Revise the following for pacing, clarity, structure, and emotional consistency. Return the revised version, then a short "Revision notes:" list.\n\n' + (body.text || ''));
      break;
    case 'humanize':
      parts.push('Rewrite the following to sound natural and human: vary sentence structure, remove repetitive or robotic phrasing, preserve voice and meaning.\n\n' + (body.text || ''));
      break;
    case 'style':
      parts.push(`Transform the following prose to the "${body.targetStyle || 'cinematic'}" style. Keep meaning and structure intact.\n\n` + (body.text || ''));
      break;
    case 'translate':
      parts.push(`Translate the following into ${body.language || 'Spanish'} while preserving tone, pacing, and emotional subtext.\n\n` + (body.text || ''));
      break;
    default:
      parts.push(body.text || '');
  }

  return [
    { role: 'system', content: systemPrompt() },
    { role: 'user', content: parts.join('\n\n') },
  ];
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }
  const body = req.body || {};
  const key = process.env.DEEPSEEK_API_KEY;
  if (!key) return res.status(500).json({ error: 'DEEPSEEK_API_KEY is not configured' });

  let messages;
  try {
    messages = buildMessages(body.action, body);
  } catch (e) {
    return res.status(400).json({ error: 'Bad request: ' + String(e) });
  }

  try {
    const r = await fetch(`${BASE_URL}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({ model: MODEL, messages, temperature: 0.8, max_tokens: 8000 }),
    });
    if (!r.ok) {
      const errText = await r.text();
      return res.status(r.status).json({ error: `DeepSeek ${r.status}: ${errText.slice(0, 400)}` });
    }
    const data = await r.json();
    const text = data.choices?.[0]?.message?.content || '';
    return res.status(200).json({ text });
  } catch (e) {
    return res.status(500).json({ error: String(e) });
  }
}
