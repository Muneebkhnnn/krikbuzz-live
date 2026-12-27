// One real call to each AI provider, so a bad key or model name shows up before it fails silently
import { ask } from './llm.js';

const keys = ['GROQ_API_KEY', 'GEMINI_API_KEY', 'OPENROUTER_API_KEY'];
const saved = keys.map(k => process.env[k]);
for (const [i, name] of ['Groq', 'Gemini', 'OpenRouter'].entries()) {
  if (!saved[i]) { console.log(`${name}: no key set`); continue; }
  keys.forEach((k, j) => { process.env[k] = i === j ? saved[i] : ''; });
  const reply = await ask('Reply with the single word OK.', 'ping', 10000);
  console.log(`${name}: ${reply ? 'works' : 'FAILED, see any error line above'}`);
}
