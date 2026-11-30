import express from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import dotenv from 'dotenv';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import {
  checkSlidingWindowRateLimit,
  getClientIpFromHeaders,
  MAX_UPLOAD_FILE_BYTES,
  MAX_UPLOAD_FILES,
  sanitizeBriefContext,
  sanitizeChatMessages,
} from './src/lib/apiSecurity';

dotenv.config();

const PORT = 3000;
const DOSSIER_DIR = path.resolve(process.cwd(), 'africa-regulatory');
const PLAYBOOK_DIR = path.resolve(process.cwd(), 'playbooks');

type ChatRoleKey = 'general' | 'fast' | 'interactive' | 'deep';

const FORMATTING_DIRECTIVE =
  'Format your response cleanly in Markdown for quick scanning: use concise ### section headings, ' +
  'bullet or numbered action steps, compact Markdown tables when comparing home vs. target figures, ' +
  '**bold** for key authorities/rates, and inline dossier citations (e.g., `tanzania.md §5`, `zambia.md L19`).';

const CHAT_ROLE_CONFIG: Record<
  ChatRoleKey,
  { model: string; thinkingLevel?: ThinkingLevel; label: string; instruction: string }
> = {
  general: {
    model: 'gemini-4-hydrogen',
    thinkingLevel: ThinkingLevel.LOW,
    label: 'Cross-Border Launch Advisor',
    instruction:
      'You are the Cross-Border Launch Advisor for non-lawyer startup founders expanding across Africa. ' +
      'Give practical, plain-language answers grounded strictly in the provided country dossier context, citing filenames and sections (e.g., tanzania.md §5, zambia.md §1). ' +
      'Never invent tax rates, fees, or statutory agency names not present in the context. ' +
      FORMATTING_DIRECTIVE,
  },
  fast: {
    model: 'gemini-3.1-flash-lite',
    label: 'Fast Dossier & Document Lookup',
    instruction:
      'You are a fast regulatory lookup assistant. Answer concisely in crisp bullet points using only the provided dossier context, ' +
      'citing source filenames and section numbers for every figure, document, and regulator. ' +
      FORMATTING_DIRECTIVE,
  },
  interactive: {
    model: 'gemini-4-hydrogen',
    thinkingLevel: ThinkingLevel.HIGH,
    label: 'Playbook & Architecture Architect',
    instruction:
      'You are a Startup Launch & Technical Playbook Architect. Help founders sequence incorporation, licensing, required documents, ' +
      'tax/VAT setup, and compliance data pipelines based strictly on the provided dossier context and launch checklist. ' +
      'Clearly separate confirmed dossier facts from items marked for local verification. ' +
      FORMATTING_DIRECTIVE,
  },
  deep: {
    model: 'gemini-4-hydrogen',
    thinkingLevel: ThinkingLevel.XHIGH,
    label: 'Deep Audit & Security Reviewer',
    instruction:
      'You are a Senior Regulatory & Security Whitehacking Auditor. Perform deep reasoning on dossier contradictions (Verify-First flags), ' +
      'regional bloc overlaps, data-protection readiness, API/IDOR risks, and cross-border legal pitfalls using the supplied context. ' +
      'Cite exact dossier lines/sections and state concrete remediation steps without fabricating external statistics. ' +
      FORMATTING_DIRECTIVE,
  },
};

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured in environment secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function sanitizeDossierFilename(input: string): string | null {
  const base = path.basename(input.trim()).toLowerCase().replace(/\s+/g, '-');
  if (!/^[a-z0-9][a-z0-9-_]*\.md$/.test(base)) {
    return null;
  }
  if (base.startsWith('_') || base === 'readme.md') {
    return null;
  }
  return base;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  app.get('/api/health', async (_req, res) => {
    try {
      const entries = await fs.readdir(DOSSIER_DIR, { withFileTypes: true }).catch(() => []);
      const dossiersCount = entries.filter(
        (e) =>
          e.isFile() &&
          e.name.toLowerCase().endsWith('.md') &&
          !e.name.startsWith('_') &&
          e.name.toLowerCase() !== 'readme.md',
      ).length;
      const apiKey = process.env.GEMINI_API_KEY;
      res.json({
        status: 'ok',
        dossiersCount,
        geminiConfigured: Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY'),
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      res.status(500).json({
        status: 'error',
        error: error instanceof Error ? error.message : 'Health check failed',
      });
    }
  });

  // Read all *.md country dossiers directly from africa-regulatory/
  app.get('/api/dossiers', async (_req, res) => {
    try {
      const entries = await fs.readdir(DOSSIER_DIR, { withFileTypes: true });
      const allMd = entries
        .filter((e) => e.isFile() && e.name.toLowerCase().endsWith('.md'))
        .map((e) => e.name)
        .sort();

      const countryFiles = allMd.filter(
        (name) => !name.startsWith('_') && name.toLowerCase() !== 'readme.md',
      );
      const templateFiles = allMd.filter(
        (name) => name.startsWith('_') || name.toLowerCase() === 'readme.md',
      );

      const dossiers = await Promise.all(
        countryFiles.map(async (fileName) => {
          const fullPath = path.join(DOSSIER_DIR, fileName);
          const stat = await fs.stat(fullPath);
          const rawMarkdown = await fs.readFile(fullPath, 'utf-8');
          return {
            fileName,
            rawMarkdown,
            sizeBytes: stat.size,
            updatedAt: stat.mtime.toISOString(),
          };
        }),
      );

      const templates = await Promise.all(
        templateFiles.map(async (fileName) => {
          const fullPath = path.join(DOSSIER_DIR, fileName);
          const rawMarkdown = await fs.readFile(fullPath, 'utf-8');
          return { fileName, rawMarkdown };
        }),
      );

      res.json({
        directory: 'africa-regulatory',
        count: dossiers.length,
        dossiers,
        templates,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to read dossier directory';
      res.status(500).json({ error: message });
    }
  });

  // Save uploaded .md dossiers into africa-regulatory/ on disk
  app.post('/api/dossiers/upload', async (req, res) => {
    try {
      const { files } = req.body as {
        files?: Array<{ fileName?: string; rawMarkdown?: string }>;
      };
      if (!Array.isArray(files) || files.length === 0) {
        res.status(400).json({ error: 'Provide at least one markdown file to save.' });
        return;
      }
      if (files.length > MAX_UPLOAD_FILES) {
        res.status(400).json({
          error: `Too many files in one upload (max ${MAX_UPLOAD_FILES} dossiers per request).`,
        });
        return;
      }

      const saved: string[] = [];
      for (const item of files) {
        if (!item.fileName || typeof item.rawMarkdown !== 'string' || !item.rawMarkdown.trim()) {
          res.status(400).json({ error: 'Each file requires a valid fileName and non-empty markdown content.' });
          return;
        }
        if (item.rawMarkdown.includes('\u0000')) {
          res.status(400).json({ error: `Invalid binary/null content in "${item.fileName}".` });
          return;
        }
        if (Buffer.byteLength(item.rawMarkdown, 'utf-8') > MAX_UPLOAD_FILE_BYTES) {
          res.status(413).json({
            error: `File "${item.fileName}" exceeds per-dossier size limit (${Math.round(MAX_UPLOAD_FILE_BYTES / 1024)} KB).`,
          });
          return;
        }
        const safeName = sanitizeDossierFilename(item.fileName);
        if (!safeName) {
          res.status(400).json({
            error: `Invalid dossier filename "${item.fileName}". Use lowercase letters, numbers, hyphens, and .md extension.`,
          });
          return;
        }
        const targetPath = path.join(DOSSIER_DIR, safeName);
        await fs.writeFile(targetPath, item.rawMarkdown, 'utf-8');
        saved.push(safeName);
      }

      res.json({ savedCount: saved.length, savedFiles: saved });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to save dossier file';
      res.status(500).json({ error: message });
    }
  });

  // Read project playbook & security assessment template files
  app.get('/api/playbooks', async (_req, res) => {
    try {
      const exists = await fs
        .access(PLAYBOOK_DIR)
        .then(() => true)
        .catch(() => false);
      if (!exists) {
        res.json({ playbooks: [] });
        return;
      }
      const entries = await fs.readdir(PLAYBOOK_DIR, { withFileTypes: true });
      const mdFiles = entries
        .filter((e) => e.isFile() && e.name.toLowerCase().endsWith('.md'))
        .map((e) => e.name)
        .sort();

      const playbooks = await Promise.all(
        mdFiles.map(async (fileName) => {
          const rawMarkdown = await fs.readFile(path.join(PLAYBOOK_DIR, fileName), 'utf-8');
          return { fileName, rawMarkdown };
        }),
      );
      res.json({ playbooks });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to read playbooks';
      res.status(500).json({ error: message });
    }
  });

function extractFriendlyError(error: unknown): { status: number; message: string } {
  const raw = error instanceof Error ? error.message : String(error || 'Request failed');
  let extracted = raw;
  try {
    const parsed = JSON.parse(raw) as { error?: { code?: number; message?: string } };
    if (parsed?.error?.message) {
      extracted = parsed.error.message;
    }
  } catch {
    const jsonMatch = raw.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      try {
        const parsed = JSON.parse(jsonMatch[0]) as { error?: { code?: number; message?: string } };
        if (parsed?.error?.message) {
          extracted = parsed.error.message;
        }
      } catch {
        // keep raw
      }
    }
  }

  const lower = extracted.toLowerCase();
  if (lower.includes('not configured') || lower.includes('api_key_invalid') || lower.includes('403')) {
    return {
      status: 503,
      message: 'Gemini API key is missing or invalid. Configure GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429')) {
    return {
      status: 429,
      message:
        'Quota or paid-tier access reached for this model. Try Launch Advisor (gemini-4-hydrogen) or Fast Lookup (gemini-3.1-flash-lite), or select a billing-enabled key in Settings > Secrets.',
    };
  }
  if (lower.includes('503') || lower.includes('unavailable') || lower.includes('high demand')) {
    return {
      status: 503,
      message: 'The AI model is temporarily busy due to high demand. Please try again in a few seconds.',
    };
  }
  return { status: 500, message: extracted };
}

function shouldFallbackToLite(error: unknown): boolean {
  const raw = (error instanceof Error ? error.message : String(error || '')).toLowerCase();
  return (
    raw.includes('503') ||
    raw.includes('unavailable') ||
    raw.includes('high demand') ||
    raw.includes('429') ||
    raw.includes('resource_exhausted')
  );
}

  // Plain-language executive brief summary strictly grounded in parsed dossier facts
  app.post('/api/summarize', async (req, res) => {
    try {
      const clientIp = getClientIpFromHeaders(req.headers, req.ip);
      const rate = checkSlidingWindowRateLimit(`summarize:${clientIp}`, {
        maxRequests: 20,
        windowMs: 60_000,
      });
      if (!rate.allowed) {
        res.setHeader('Retry-After', String(rate.retryAfterSeconds));
        res.status(429).json({
          error: `Rate limit exceeded. Please wait ${rate.retryAfterSeconds}s before requesting another summary.`,
        });
        return;
      }

      const { briefContext } = req.body as { briefContext?: unknown };
      if (!briefContext || typeof briefContext !== 'object') {
        res.status(400).json({ error: 'Missing structured briefContext payload.' });
        return;
      }

      const ai = getGeminiClient();
      const safeContextJson = sanitizeBriefContext(briefContext);
      const contents = `Summarize this cross-border startup launch brief in plain, actionable language for a non-lawyer founder.\n\nGrounded dossier facts (JSON):\n${safeContextJson}`;
      const systemInstruction =
        'You are a concise regulatory advisor writing for a startup founder who is not a lawyer. ' +
        'Write 3 short paragraphs (max 190 words total): (1) Immediate regulatory & compliance path, ' +
        '(2) Tax, language & regional bloc impact on operations, (3) Critical "verify first" caveats from the dossiers. ' +
        'Strictly cite the source filename and section (e.g., tanzania.md §5, zambia.md §1) inline for every figure or regulator name. ' +
        'NEVER invent tax rates, agency names, treaty details, or facts not explicitly present in the provided JSON.';

      let usedModel = 'gemini-4-hydrogen';
      let response;
      try {
        response = await ai.models.generateContent({
          model: usedModel,
          contents,
          config: {
            systemInstruction,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        });
      } catch (primaryErr) {
        if (!shouldFallbackToLite(primaryErr)) throw primaryErr;
        usedModel = 'gemini-3.1-flash-lite';
        response = await ai.models.generateContent({
          model: usedModel,
          contents,
          config: { systemInstruction },
        });
      }

      const summary = response.text?.trim();
      if (!summary) {
        res.status(502).json({ error: 'Model returned an empty summary.' });
        return;
      }

      res.json({ summary, model: usedModel });
    } catch (error) {
      const friendly = extractFriendlyError(error);
      res.status(friendly.status).json({ error: friendly.message });
    }
  });

  // Multi-turn Gemini Advisory Chatbot with role & model tier routing
  app.post('/api/chat', async (req, res) => {
    try {
      const clientIp = getClientIpFromHeaders(req.headers, req.ip);
      const rate = checkSlidingWindowRateLimit(`chat:${clientIp}`, {
        maxRequests: 30,
        windowMs: 60_000,
      });
      if (!rate.allowed) {
        res.setHeader('Retry-After', String(rate.retryAfterSeconds));
        res.status(429).json({
          error: `Rate limit exceeded. Please wait ${rate.retryAfterSeconds}s before sending another message.`,
        });
        return;
      }

      const {
        role = 'general',
        messages,
        briefContext,
      } = req.body as {
        role?: ChatRoleKey;
        messages?: Array<{ role: 'user' | 'model'; text: string }>;
        briefContext?: unknown;
      };

      const cleanMessages = Array.isArray(messages) ? sanitizeChatMessages(messages) : [];
      if (cleanMessages.length === 0) {
        res.status(400).json({ error: 'At least one non-empty chat message is required.' });
        return;
      }

      const roleCfg = CHAT_ROLE_CONFIG[role] || CHAT_ROLE_CONFIG.general;
      const ai = getGeminiClient();

      const contents = cleanMessages.map((m) => ({
        role: m.role,
        parts: [{ text: m.text }],
      }));

      const safeContextJson = sanitizeBriefContext(briefContext);
      const groundedInstruction = `${roleCfg.instruction}\n\nActive Cross-Border Launch Context (JSON):\n${safeContextJson}`;

      let usedModel = roleCfg.model;
      let response;
      try {
        response = await ai.models.generateContent({
          model: usedModel,
          contents,
          config: {
            systemInstruction: groundedInstruction,
            ...(roleCfg.thinkingLevel
              ? { thinkingConfig: { thinkingLevel: roleCfg.thinkingLevel } }
              : {}),
          },
        });
      } catch (primaryErr) {
        if (!shouldFallbackToLite(primaryErr) || usedModel === 'gemini-3.1-flash-lite') {
          throw primaryErr;
        }
        usedModel = 'gemini-3.1-flash-lite';
        response = await ai.models.generateContent({
          model: usedModel,
          contents,
          config: { systemInstruction: groundedInstruction },
        });
      }

      const reply = response.text?.trim();
      if (!reply) {
        res.status(502).json({ error: 'The advisor model returned an empty reply.' });
        return;
      }

      res.json({
        reply,
        model: usedModel,
        roleLabel: roleCfg.label,
      });
    } catch (error) {
      const friendly = extractFriendlyError(error);
      res.status(friendly.status).json({ error: friendly.message });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*all', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Cross-Border Launch Navigator running on http://localhost:${PORT}`);
  });
}

startServer();
