// Single entry point for AI: Gemini first, OpenRouter when Gemini answers 429.
// Returns null on any failure so callers can fall back.
const until = { groq: 0, gemini: 0, openrouter: 0 }; // skip a provider until this time after a 429
const COOLDOWN = 60_000;

async function post(url, headers, body, timeout) {
  const res = await fetch(url, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body), signal: AbortSignal.timeout(timeout),
  });
  if (!res.ok) throw Object.assign(new Error(`${new URL(url).host} ${res.status}`), { status: res.status });
  return res.json();
}

async function gemini(system, text, timeout) {
  const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
  const data = await post(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    { 'x-goog-api-key': process.env.GEMINI_API_KEY },
    { systemInstruction: { parts: [{ text: system }] }, contents: [{ role: 'user', parts: [{ text }] }] },
    timeout);
  return data.candidates?.[0]?.content?.parts?.map(p => p.text ?? '').join('');
}

async function openrouter(system, text, timeout) {
  const data = await post(
    'https://openrouter.ai/api/v1/chat/completions',
    { Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}` },
    { model: process.env.OPENROUTER_MODEL || 'openrouter/free',
      messages: [{ role: 'system', content: system }, { role: 'user', content: text }] },
    timeout);
  return data.choices?.[0]?.message?.content?.replace(/<think>[\s\S]*?<\/think>/g, '');
}

async function groq(system, text, timeout) {
  const data = await post(
    'https://api.groq.com/openai/v1/chat/completions',
    { Authorization: `Bearer ${process.env.GROQ_API_KEY}` },
    { model: process.env.GROQ_MODEL || 'openai/gpt-oss-20b',
      messages: [{ role: 'system', content: system }, { role: 'user', content: text }] },
    timeout);
  return data.choices?.[0]?.message?.content;
}

async function attempt(name, call) {
  if (Date.now() < until[name]) return { limited: true, text: null };
  try {
    return { text: (await call())?.trim() || null };
  } catch (e) {
    console.error(e.message);
    const limited = e.status === 429;
    if (limited) until[name] = Date.now() + COOLDOWN;
    return { limited, text: null };
  }
}

// Commentary and summaries are capped so moderation and Ask keep some free quota
let recentBackground = [], day = '', openrouterToday = 0;
function geminiSlot() {
  const now = Date.now();
  recentBackground = recentBackground.filter(t => now - t < 60_000);
  return recentBackground.length < 10 && recentBackground.push(now) > 0;
}
function openrouterSlot() {
  const today = new Date().toDateString();
  if (day !== today) [day, openrouterToday] = [today, 0];
  return openrouterToday++ < 20;
}

// Tries each provider with a key until one answers
export async function ask(system, text, timeout = 3000, { background = false } = {}) {
  const providers = [
    ['groq', process.env.GROQ_API_KEY, groq, () => true],
    ['gemini', process.env.GEMINI_API_KEY, gemini, geminiSlot],
    ['openrouter', process.env.OPENROUTER_API_KEY, openrouter, openrouterSlot],
  ];
  for (const [name, key, call, slot] of providers) {
    if (!key || Date.now() < until[name] || (background && !slot())) continue;
    // Free OpenRouter models are slower, so allow them more time
    const { text: reply } = await attempt(name, () => call(system, text, name === 'openrouter' ? Math.max(timeout, 8000) : timeout));
    if (reply) return reply;
  }
  return null;
}
