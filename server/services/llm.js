// LLM client for any OpenAI-compatible Chat Completions API.
// Works with: Ollama (free, local: http://localhost:11434/v1), Groq, OpenAI, Google Gemini's OpenAI-compatible
// endpoint, OpenRouter, LM Studio, etc. Configure via environment variables (never exposed to the browser):
//   LLM_BASE_URL, LLM_API_KEY (optional for Ollama), LLM_MODEL
// When not configured, callers fall back to deterministic algorithms and label their output accordingly.

// Optional scope 'tutor': if TUTOR_LLM_BASE_URL is set, the AI Tutor uses its own TUTOR_LLM_* settings so that
// enabling it does not switch on the LLM for other modules. Without a scope (all other callers) nothing changes.
const cfg = (scope) => {
  const p = scope === 'tutor' && process.env.TUTOR_LLM_BASE_URL ? 'TUTOR_LLM_' : 'LLM_';
  return {
    baseUrl: (process.env[`${p}BASE_URL`] || '').replace(/\/+$/, ''),
    apiKey: process.env[`${p}API_KEY`] || '',
    model: process.env[`${p}MODEL`] || '',
    timeoutMs: Number(process.env[`${p}TIMEOUT_MS`] || process.env.LLM_TIMEOUT_MS || 60000),
  };
};

export function llmAvailable(scope) {
  const c = cfg(scope);
  return Boolean(c.baseUrl && c.model);
}
export function llmInfo(scope) {
  const c = cfg(scope);
  return { configured: llmAvailable(scope), model: c.model || null, provider: c.baseUrl ? new URL(c.baseUrl).host : null };
}

export class LlmError extends Error {
  constructor(message, status) { super(message); this.status = status; }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function chat(messages, { temperature = 0.4, maxTokens = 1200, json = false, scope } = {}) {
  const c = cfg(scope);
  if (!llmAvailable(scope)) throw new LlmError('LLM is not configured', 503);
  const body = { model: c.model, messages, temperature, max_tokens: maxTokens };
  if (json) body.response_format = { type: 'json_object' };
  let lastErr;
  for (let attempt = 0; attempt < 3; attempt++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), c.timeoutMs);
    try {
      const res = await fetch(`${c.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(c.apiKey ? { Authorization: `Bearer ${c.apiKey}` } : {}) },
        body: JSON.stringify(body),
        signal: ctrl.signal,
      });
      if (res.status === 429 || res.status >= 500) {
        lastErr = new LlmError(`LLM provider returned ${res.status}`, res.status);
        // free tiers limit tokens per minute: wait as long as the provider asks (capped), else back off exponentially
        const after = Number(res.headers.get('retry-after'));
        await sleep(res.status === 429 && after > 0 ? Math.min(after, 15) * 1000 : 1000 * 2 ** attempt);
        continue;
      }
      if (res.status === 400 && json && attempt === 0) {
        // some providers don't support response_format — retry without it
        delete body.response_format;
        continue;
      }
      if (!res.ok) throw new LlmError(`LLM provider returned ${res.status}: ${(await res.text()).slice(0, 200)}`, res.status);
      const data = await res.json();
      const content = data?.choices?.[0]?.message?.content;
      if (typeof content !== 'string') throw new LlmError('LLM returned an empty response', 502);
      return content.trim();
    } catch (e) {
      lastErr = e.name === 'AbortError' ? new LlmError('LLM request timed out', 504) : e;
      if (!(e instanceof LlmError) || e.status >= 500 || e.status === 429) { await sleep(800 * 2 ** attempt); continue; }
      throw lastErr;
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastErr || new LlmError('LLM request failed', 502);
}

/** Ask for JSON and validate it with a zod schema. Throws LlmError if the model's output is invalid. */
export async function chatJson(messages, schema, opts = {}) {
  const text = await chat(messages, { ...opts, json: true });
  const parsed = extractJson(text);
  if (parsed === undefined) throw new LlmError('LLM did not return valid JSON', 502);
  const result = schema.safeParse(parsed);
  if (!result.success) throw new LlmError(`LLM JSON failed validation: ${result.error.issues[0]?.message}`, 502);
  return result.data;
}

export function extractJson(text) {
  const t = String(text).replace(/```(json)?/g, '').trim();
  try { return JSON.parse(t); } catch { /* fallthrough */ }
  const start = t.search(/[[{]/);
  if (start === -1) return undefined;
  const open = t[start], close = open === '{' ? '}' : ']';
  const end = t.lastIndexOf(close);
  if (end <= start) return undefined;
  try { return JSON.parse(t.slice(start, end + 1)); } catch { return undefined; }
}
