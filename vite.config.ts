import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig, loadEnv, type Plugin } from 'vite';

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
