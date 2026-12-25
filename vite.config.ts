import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig, loadEnv, type Plugin } from 'vite';

function pcm16ToWav(pcmBuffer: Buffer, sampleRate = 24000, channels = 1): Buffer {
  const bitsPerSample = 16;
  const byteRate = (sampleRate * channels * bitsPerSample) / 8;
  const blockAlign = (channels * bitsPerSample) / 8;
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcmBuffer.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcmBuffer.length, 40);
  return Buffer.concat([header, pcmBuffer]);
}

function localGeminiProxyPlugin(env: Record<string, string>): Plugin {
  return {
    name: 'local-gemini-api-proxy',
    configureServer(server) {
      server.middlewares.use('/api/gemini', async (req, res) => {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        const key = (env.GEMINI_API_KEY || process.env.GEMINI_API_KEY || '').trim();

        if (req.method === 'GET') {
          res.statusCode = 200;
          res.end(JSON.stringify({ configured: Boolean(key) }));
          return;
        }

        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.end(JSON.stringify({ error: 'Method Not Allowed' }));
          return;
        }

        if (!key) {
          res.statusCode = 503;
          res.end(
            JSON.stringify({
              error: 'SERVER_API_KEY_MISSING: Chưa cấu hình GEMINI_API_KEY trong .env.local',
            })
          );
          return;
        }

        try {
          const chunks: Buffer[] = [];
          for await (const chunk of req) {
            chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
          }
          const raw = Buffer.concat(chunks).toString('utf8');
          const parsed = JSON.parse(raw || '{}') as { model?: string; contents?: unknown };
          const { GoogleGenAI } = await import('@google/genai');
          const ai = new GoogleGenAI({ apiKey: key });
          const model = parsed.model?.trim() || 'gemini-3-flash-preview';
          const response = await ai.models.generateContent({
            model,
            contents: parsed.contents as Parameters<
              typeof ai.models.generateContent
            >[0]['contents'],
          });
          res.statusCode = 200;
          res.end(JSON.stringify({ text: response.text || '', model }));
        } catch (err) {
          const anyErr = err as Error & { status?: number };
          res.statusCode =
            typeof anyErr?.status === 'number' && anyErr.status >= 400 ? anyErr.status : 500;
          res.end(JSON.stringify({ error: anyErr?.message || String(err) }));
        }
      });

      server.middlewares.use('/api/tts', async (req, res) => {
        const key = (env.GEMINI_API_KEY || process.env.GEMINI_API_KEY || '').trim();
        if (req.method !== 'POST' || !key) {
          res.statusCode = req.method !== 'POST' ? 405 : 503;
          res.end(JSON.stringify({ error: 'TTS unavailable' }));
          return;
        }
        try {
          const chunks: Buffer[] = [];
          for await (const chunk of req) {
            chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
          }
          const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}') as {
            text?: string;
            voiceName?: string;
          };
          const text = parsed.text?.trim();
          if (!text) {
            res.statusCode = 400;
            res.end(JSON.stringify({ error: 'Missing text' }));
            return;
          }
          const { GoogleGenAI } = await import('@google/genai');
          const ai = new GoogleGenAI({ apiKey: key });
          const response = await ai.models.generateContent({
            model: 'gemini-2.5-flash-preview-tts',
            contents: `Read this English sentence aloud warmly, brightly, and clearly like a friendly female primary school English teacher talking to a 9-year-old child. Use cheerful, encouraging, natural intonation. Speak ONLY the exact sentence below:\n\n${text}`,
            config: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName: parsed.voiceName || 'Aoede' },
                },
              },
            },
          });
          const inlineData = response.candidates?.[0]?.content?.parts?.[0]?.inlineData;
          if (!inlineData?.data) throw new Error('Empty audio');
          const rawBuf = Buffer.from(inlineData.data, 'base64');
          const wavBuf = pcm16ToWav(rawBuf, 24000);
          res.setHeader('Content-Type', 'audio/wav');
          res.statusCode = 200;
          res.end(wavBuf);
        } catch (err) {
          res.statusCode = 502;
          res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    plugins: [react(), tailwindcss(), localGeminiProxyPlugin(env)],
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
