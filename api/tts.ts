import { GoogleGenAI } from '@google/genai';

interface VercelReq {
  method?: string;
  body?: unknown;
}

interface VercelRes {
  status: (code: number) => VercelRes;
  json: (data: unknown) => void;
  send: (data: Buffer) => void;
  setHeader: (name: string, value: string) => void;
}

interface TtsBody {
  text?: string;
  voiceName?: string;
}

const TTS_MODELS = [
  'gemini-2.5-flash-preview-tts',
  'gemini-3.1-flash-tts-preview',
  'gemini-3.8-flash-lite-tts',
];

/**
 * Wraps raw signed 16-bit little-endian mono PCM bytes into a standard RIFF WAV buffer.
 */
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

function parseSampleRate(mimeType?: string): number {
  if (!mimeType) return 24000;
  const match = mimeType.match(/rate=(\d+)/i);
  return match ? Number(match[1]) || 24000 : 24000;
}

export default async function handler(req: VercelReq, res: VercelRes): Promise<void> {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method Not Allowed' });
    return;
  }

  const serverApiKey = process.env.GEMINI_API_KEY?.trim();
  if (!serverApiKey) {
    res.status(503).json({ error: 'SERVER_API_KEY_MISSING' });
    return;
  }

  try {
    const body = (
      typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {}
    ) as TtsBody;

    const text = body.text?.trim();
    if (!text || text.length > 260) {
      res.status(400).json({ error: 'Invalid text for TTS' });
      return;
    }

    const voiceName = body.voiceName?.trim() || 'Aoede';
    const ai = new GoogleGenAI({ apiKey: serverApiKey });
    const wordCount = Math.max(1, text.split(/\s+/).length);
    // Guard against runaway/hallucinated speech (e.g. reading extra instructions)
    const maxAllowedSec = Math.max(4.5, wordCount * 1.15);
    let lastError = 'TTS failed';

    for (const model of TTS_MODELS) {
      try {
        const response = await ai.models.generateContent({
          model,
          // Concise official Gemini TTS director format: never leaks long instructions!
          contents: `Say warmly: "${text}"`,
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName },
              },
            },
          },
        });

        const part = response.candidates?.[0]?.content?.parts?.[0];
        const inlineData = part?.inlineData;
        if (!inlineData?.data) {
          throw new Error('Empty audio data returned from Gemini TTS');
        }

        const rawBuf = Buffer.from(inlineData.data, 'base64');
        const mime = inlineData.mimeType || 'audio/L16;codec=pcm;rate=24000';
        const isPcm = /pcm|L16/i.test(mime);
        const sampleRate = parseSampleRate(mime);

        if (isPcm) {
          const durationSec = rawBuf.length / (sampleRate * 2);
          if (durationSec < 0.25 || durationSec > maxAllowedSec) {
            throw new Error(`Unexpected TTS audio duration: ${durationSec.toFixed(2)}s`);
          }
        }

        const outBuf = isPcm ? pcm16ToWav(rawBuf, sampleRate) : rawBuf;
        res.setHeader('Content-Type', isPcm ? 'audio/wav' : mime);
        res.setHeader('Cache-Control', 'no-store');
        res.status(200).send(outBuf);
        return;
      } catch (err) {
        lastError = err instanceof Error ? err.message : String(err);
      }
    }

    res.status(502).json({ error: lastError });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
}
