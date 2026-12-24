import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { buildSystemPrompt, PARSE_RESPONSE_JSON_SCHEMA } from './src/core/parser/llmPrompt';
import type { MedScheduleItem } from './src/types/schema';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '12mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
    });
  });

  app.post('/api/parse', async (req, res) => {
    try {
      const { text, audioBase64, audioMimeType, medSchedule, anchorDate } = req.body as {
        text?: string;
        audioBase64?: string | null;
        audioMimeType?: string | null;
        medSchedule?: MedScheduleItem[];
        anchorDate?: string;
      };

      const cleanText = typeof text === 'string' ? text.trim() : '';
      const hasAudio = typeof audioBase64 === 'string' && audioBase64.length > 0;

      if (!cleanText && !hasAudio) {
        return res.status(400).json({ error: 'Provide text or audio to parse.' });
      }

      const ai = getAiClient();
      if (!ai) {
        return res.status(503).json({
          error:
            'Server Gemini API key is not configured in Settings > Secrets. Switch Parser Mode to "Local Offline Parser" in Setup to parse locally without an API key.',
        });
      }

      const safeAnchor =
        typeof anchorDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(anchorDate)
          ? anchorDate
          : new Date().toISOString().slice(0, 10);

      const safeSchedule = Array.isArray(medSchedule) ? medSchedule : [];
      const systemInstruction = buildSystemPrompt(safeSchedule, safeAnchor);

      const inputContent = hasAudio
        ? [
            {
              type: 'audio' as const,
              mime_type: audioMimeType || 'audio/webm',
              data: audioBase64!,
            },
            {
              type: 'text' as const,
              text:
                cleanText ||
                'Transcribe this voice journal entry faithfully into the transcript field and extract structured fields strictly following null/0/[] rules.',
            },
          ]
        : cleanText;

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: inputContent,
        system_instruction: systemInstruction,
        generation_config: {
          thinking_level: 'low',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: PARSE_RESPONSE_JSON_SCHEMA,
        },
        store: false,
      });

      const outputText = interaction.output_text?.trim();
      if (!outputText) {
        return res.status(502).json({ error: 'Model returned an empty parsing response.' });
      }

      const parsed = JSON.parse(outputText);
      return res.json({ parsed });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unexpected parsing error';
      const status =
        message.includes('API_KEY_INVALID') || message.includes('PERMISSION_DENIED')
          ? 403
          : message.includes('RESOURCE_EXHAUSTED')
            ? 429
            : 500;
      return res.status(status).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`StillaLog server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start StillaLog server:', err);
  process.exit(1);
});
