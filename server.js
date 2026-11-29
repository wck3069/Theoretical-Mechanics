import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

const AI_BASE = (process.env.TM_AI_BASE || '').trim().replace(/\/+$/, '');
const AI_MODEL = (process.env.TM_AI_MODEL || '').trim();
const AI_KEY = (process.env.TM_AI_KEY || '').trim();
const AI_TIMEOUT = Number(process.env.TM_AI_TIMEOUT) || 120;
const EFFORT_FAST = process.env.TM_AI_EFFORT_FAST || 'minimal';
const EFFORT_DEEP = process.env.TM_AI_EFFORT_DEEP || 'medium';

const KB_PATH = path.join(__dirname, 'data', 'knowledge.json');
let kb = { modules: [], chunk_count: 0 };
try {
  kb = JSON.parse(fs.readFileSync(KB_PATH, 'utf-8'));
} catch (err) {
  console.warn('[server] Failed to load data/knowledge.json:', err.message);
}

const MODULES = Array.isArray(kb.modules) ? kb.modules : [];
const CHUNKS_COUNT = MODULES.reduce(
  (sum, m) => sum + (Array.isArray(m.chunks) ? m.chunks.length : 0),
  0,
);

const GREETING_RE =
  /^\s*(你好|您好|哈喽|嗨|hi|hello|hey|在吗|在不在|老师好|同学好)[\s!！。,.，?？~～]*$/i;

const BLOCKED_PREFIXES = [
  '/.',
  '/node_modules',
  '/server.js',
  '/package.json',
  '/package-lock.json',
  '/metadata.json',
  '/tools/ai.env',
];

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '64kb' }));

// CORS headers matching original ai_server.py
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }
  next();
});

// Block direct HTTP access to server/config files
app.use((req, res, next) => {
  const reqPath = req.path.toLowerCase();
  if (
    BLOCKED_PREFIXES.some(
      (prefix) => reqPath === prefix || reqPath.startsWith(prefix + '/'),
    )
  ) {
    return res.status(404).json({ error: 'not_found' });
  }
  next();
});

app.get('/__live', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.type('text/plain').send('ready');
});

app.get('/api/health', (_req, res) => {
  const configured = Boolean(AI_KEY && AI_BASE && AI_MODEL);
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    ok: true,
    upstream: configured,
    configured,
    probe: configured,
    probe_age: null,
    base: configured ? AI_BASE : '',
    model: configured ? AI_MODEL : '',
    kb_chunks: CHUNKS_COUNT,
    version: 1,
    mode_hint: 'node',
    pipeline: configured ? 'upstream' : 'offline',
    busy: 0,
    max_concurrent: 4,
    rate_per_min: 30,
  });
});

app.get('/api/modules', (_req, res) => {
  const records = MODULES.map(({ chunks: _chunks, ...rest }) => rest);
  res.setHeader('Cache-Control', 'no-store');
  res.json(records);
});

app.post('/api/ask', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const question = typeof body.question === 'string' ? body.question.trim() : '';
  const mode = body.mode === 'deep' ? 'deep' : 'fast';

  if (!question || question.length > 2000) {
    return res.status(400).json({ error: 'invalid_question' });
  }

  if (GREETING_RE.test(question)) {
    return res.json({
      answer: '你好同学，有什么问题？',
      sources: [],
      mode,
      model: 'rule',
      pipeline: 'rule',
      reviewed: true,
      draft_ms: 0,
      ms: 0,
      upstream: true,
    });
  }

  // If no upstream LLM is configured, return 503 so tm-ai-panel.js falls back
  // cleanly to its built-in client-side offline KB retrieval.
  if (!AI_KEY || !AI_BASE || !AI_MODEL) {
    return res.status(503).json({
      error: 'upstream_offline',
      detail: 'Upstream AI service is not configured; using local retrieval.',
      fallback: 'local-retrieval',
    });
  }

  const start = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), AI_TIMEOUT * 1000);

  try {
    const history = Array.isArray(body.history) ? body.history.slice(-6) : [];
    const messages = [
      {
        role: 'system',
        content:
          '你是《理论力学·交互讲义》的助教。回答简洁准确，公式使用简单 LaTeX（$...$）。',
      },
      ...history
        .filter((h) => h && typeof h.content === 'string')
        .map((h) => ({
          role: h.role === 'assistant' ? 'assistant' : 'user',
          content: h.content.slice(0, 2000),
        })),
      { role: 'user', content: question },
    ];

    const upstreamResp = await fetch(`${AI_BASE}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${AI_KEY}`,
      },
      body: JSON.stringify({
        model: AI_MODEL,
        messages,
        temperature: 0.2,
        max_tokens: mode === 'deep' ? 500 : 220,
        reasoning_effort: mode === 'deep' ? EFFORT_DEEP : EFFORT_FAST,
      }),
      signal: controller.signal,
    });

    if (!upstreamResp.ok) {
      throw new Error(`Upstream HTTP ${upstreamResp.status}`);
    }

    const data = await upstreamResp.json();
    const msg = data?.choices?.[0]?.message || {};
    const answer = String(msg.content || msg.reasoning_content || '').trim();

    return res.json({
      answer: answer || '未能生成回答，请稍后再试。',
      sources: [],
      mode,
      model: AI_MODEL,
      pipeline: 'upstream',
      reviewed: true,
      draft_ms: 0,
      ms: Date.now() - start,
      upstream: true,
    });
  } catch (err) {
    return res.status(503).json({
      error: 'upstream_offline',
      detail: err instanceof Error ? err.message : String(err),
      fallback: 'local-retrieval',
    });
  } finally {
    clearTimeout(timer);
  }
});

// Serve static site files from repository root
app.use(
  express.static(__dirname, {
    index: 'index.html',
    dotfiles: 'ignore',
    setHeaders(res, filePath) {
      if (filePath.endsWith('.html') || filePath.endsWith('.htm')) {
        res.setHeader(
          'Cache-Control',
          'no-store, no-cache, must-revalidate, max-age=0',
        );
      } else if (filePath.endsWith('.js') || filePath.endsWith('.css')) {
        res.setHeader('Cache-Control', 'no-cache');
      }
    },
  }),
);

app.listen(PORT, HOST, () => {
  console.log(`Server listening on http://${HOST}:${PORT}/`);
});
