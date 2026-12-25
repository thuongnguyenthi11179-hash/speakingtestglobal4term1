import { GoogleGenAI } from '@google/genai';

interface VercelReq {
  method?: string;
  body?: unknown;
}

interface VercelRes {
  status: (code: number) => VercelRes;
  json: (data: unknown) => void;
  setHeader: (name: string, value: string) => void;
}

interface GeminiProxyBody {
  model?: string;
  contents?: unknown;
}

function extractError(err: unknown): { status: number; message: string } {
  if (err instanceof Error) {
    const anyErr = err as Error & { status?: number };
    const status =
      typeof anyErr.status === 'number' && anyErr.status >= 400 && anyErr.status < 600
        ? anyErr.status
        : 500;
    return { status, message: err.message || 'Gemini API error' };
  }
  return { status: 500, message: String(err || 'Unknown server error') };
}

export default async function handler(req: VercelReq, res: VercelRes): Promise<void> {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'GET') {
    const configured = Boolean(process.env.GEMINI_API_KEY?.trim());
    res.status(200).json({ configured });
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method Not Allowed' });
    return;
  }

  const serverApiKey = process.env.GEMINI_API_KEY?.trim();
  if (!serverApiKey) {
    res.status(503).json({
      error:
        'SERVER_API_KEY_MISSING: Chưa cấu hình GEMINI_API_KEY trong Vercel Environment Variables.',
    });
    return;
  }

  try {
    const body = (
      typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {}
    ) as GeminiProxyBody;

    const model = body.model?.trim() || 'gemini-3-flash-preview';
    if (!body.contents) {
      res.status(400).json({ error: 'Missing contents payload.' });
      return;
    }

    const ai = new GoogleGenAI({ apiKey: serverApiKey });
    const response = await ai.models.generateContent({
      model,
      contents: body.contents as Parameters<typeof ai.models.generateContent>[0]['contents'],
    });

    res.status(200).json({
      text: response.text || '',
      model,
    });
  } catch (err) {
    const { status, message } = extractError(err);
    res.status(status).json({ error: message });
  }
}
