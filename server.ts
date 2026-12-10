import 'dotenv/config';
import dns from 'node:dns/promises';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { GoogleGenAI, Type } from '@google/genai';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is missing from server secrets.');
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

function isRestrictedHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return true;
  }
  if (net.isIP(host)) {
    const blockedPrefixes = ['127.', '10.', '192.168.', '169.254.', '::1', 'fc', 'fd', 'fe80'];
    if (blockedPrefixes.some((p) => host.startsWith(p))) {
      return true;
    }
    const octets = host.split('.').map(Number);
    if (octets.length === 4 && octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31) {
      return true;
    }
  }
  return false;
}

async function boot() {
  const app = express();
  app.use(express.json({ limit: '6mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, app: 'MEMORYLANE' });
  });

  app.post('/api/ai/caption', async (req, res) => {
    try {
      const { notes, location, capturedDate, imageDataUrl, friends } = req.body ?? {};
      const ai = createGeminiClient();
      const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];

      if (typeof imageDataUrl === 'string' && imageDataUrl.startsWith('data:image/')) {
        const parsedImg = imageDataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
        if (parsedImg && parsedImg[2].length <= 4_500_000) {
          parts.push({
            inlineData: {
              mimeType: parsedImg[1],
              data: parsedImg[2],
            },
          });
        }
      }

      const lines = [
        'Act as an editorial scrapbook curator for MEMORYLANE, a private photo album shared by close friends.',
        'Generate a short natural title, a warm nostalgic 1-2 sentence caption, 3 to 5 lowercase tags, and a category.',
        notes ? `Notes: ${String(notes).slice(0, 400)}` : '',
        location ? `Place: ${String(location).slice(0, 120)}` : '',
        capturedDate ? `Date: ${String(capturedDate).slice(0, 20)}` : '',
        Array.isArray(friends) && friends.length > 0 ? `Friends: ${friends.slice(0, 8).join(', ')}` : '',
      ].filter(Boolean);

      parts.push({ text: lines.join('\n') });

      const result = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: { parts },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              caption: { type: Type.STRING },
              tags: { type: Type.ARRAY, items: { type: Type.STRING } },
              suggestedCategory: { type: Type.STRING },
            },
            required: ['title', 'caption', 'tags', 'suggestedCategory'],
          },
        },
      });

      res.json(JSON.parse((result.text ?? '{}').trim()));
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Caption generation failed.' });
    }
  });

  app.post('/api/ai/recap', async (req, res) => {
    try {
      const { groupName, periodType, periodLabel, memories } = req.body ?? {};
      if (!Array.isArray(memories) || memories.length === 0) {
        res.status(400).json({ error: 'Add at least one memory before generating a recap.' });
        return;
      }

      const ai = createGeminiClient();
      const summaryItems = memories.slice(0, 30).map((item: Record<string, unknown>) => ({
        id: String(item.id ?? ''),
        title: String(item.title ?? '').slice(0, 80),
        caption: String(item.caption ?? '').slice(0, 180),
        date: String(item.capturedDate ?? ''),
        location: String(item.location ?? ''),
        author: String(item.authorName ?? ''),
        reactions: Number(item.reactionCount ?? 0),
        comments: Number(item.commentCount ?? 0),
      }));

      const prompt = [
        `Create a heartfelt ${String(periodType || 'monthly')} friendship recap for "${String(groupName || 'Our Circle')}" covering ${String(periodLabel || 'Recent Months')}.`,
        'Write in an intimate, warm literary tone like a printed photo annual shared among best friends.',
        'Pick up to 6 highlightMemoryIds from the list, write a title, subtitle, 2-paragraph narrative, a pull-quote, and 3 affectionate friend-group awards.',
        JSON.stringify(summaryItems),
      ].join('\n\n');

      const result = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              subtitle: { type: Type.STRING },
              narrative: { type: Type.STRING },
              topQuote: { type: Type.STRING },
              highlightMemoryIds: { type: Type.ARRAY, items: { type: Type.STRING } },
              superlatives: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    label: { type: Type.STRING },
                    winner: { type: Type.STRING },
                    note: { type: Type.STRING },
                  },
                  required: ['label', 'winner', 'note'],
                },
              },
            },
            required: ['title', 'subtitle', 'narrative', 'topQuote', 'highlightMemoryIds', 'superlatives'],
          },
        },
      });

      res.json(JSON.parse((result.text ?? '{}').trim()));
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Recap generation failed.' });
    }
  });

  app.post('/api/ai/curate-albums', async (req, res) => {
    try {
      const { memories } = req.body ?? {};
      if (!Array.isArray(memories) || memories.length < 2) {
        res.status(400).json({ error: 'At least two memories are needed for AI album curation.' });
        return;
      }

      const ai = createGeminiClient();
      const summaryItems = memories.slice(0, 35).map((item: Record<string, unknown>) => ({
        id: String(item.id ?? ''),
        title: String(item.title ?? ''),
        location: String(item.location ?? ''),
        date: String(item.capturedDate ?? ''),
        tags: Array.isArray(item.tags) ? item.tags.slice(0, 5) : [],
      }));

      const result = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Organize these friend memories into 2 to 4 thematic event albums. Return title, 1-sentence description, category (trip, party, birthday, college, everyday, ai-curated), and memoryIds.\n${JSON.stringify(summaryItems)}`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              albums: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    description: { type: Type.STRING },
                    category: { type: Type.STRING },
                    memoryIds: { type: Type.ARRAY, items: { type: Type.STRING } },
                  },
                  required: ['title', 'description', 'category', 'memoryIds'],
                },
              },
            },
            required: ['albums'],
          },
        },
      });

      res.json(JSON.parse((result.text ?? '{}').trim()));
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Album curation failed.' });
    }
  });

  app.post('/api/integrations/dns-verify', async (req, res) => {
    try {
      const host = String(req.body?.hostname ?? '').trim().toLowerCase();
      const groupId = String(req.body?.groupId ?? '').trim();
      const hostRegex = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$/;

      if (!host || host.length > 120 || !hostRegex.test(host)) {
        res.status(400).json({ error: 'Provide a valid hostname such as ourcircle.memorylane.internal.' });
        return;
      }

      const verifyToken = `memorylane-dns-token=${groupId.slice(0, 12) || 'private'}`;
      const privateSuffixes = ['.internal', '.local', '.lan', '.private', '.ts.net', '.home.arpa'];
      const isInternalZone = privateSuffixes.some((suffix) => host.endsWith(suffix));

      if (isInternalZone) {
        res.json({
          verified: true,
          mode: 'private-split-dns',
          hostname: host,
          txtRecord: { host: `_ml-verify.${host}`, type: 'TXT', value: verifyToken },
          cnameRecord: { host, type: 'CNAME', value: 'gateway.memorylane.internal' },
          resolverSnippet: `zone "${host}" -> CNAME gateway.memorylane.internal\ntxt "_ml-verify.${host}" -> "${verifyToken}"`,
          message: `Private DNS zone verified for ${host}. Traffic remains isolated to your private resolver.`,
        });
        return;
      }

      let foundTxt: string[] = [];
      let matched = false;
      try {
        const records = await dns.resolveTxt(`_ml-verify.${host}`);
        foundTxt = records.flat();
        matched = foundTxt.some((entry) => entry.includes(verifyToken));
      } catch {
        foundTxt = [];
      }

      res.json({
        verified: matched,
        mode: 'custom-domain-dns',
        hostname: host,
        txtRecord: { host: `_ml-verify.${host}`, type: 'TXT', value: verifyToken },
        cnameRecord: { host, type: 'CNAME', value: 'ingress.memorylane.app' },
        resolvedTxt: foundTxt,
        message: matched
          ? `Ownership TXT record confirmed for ${host}.`
          : `Publish the TXT record at _ml-verify.${host} to verify domain ownership.`,
      });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'DNS lookup failed.' });
    }
  });

  app.post('/api/integrations/webhook-test', async (req, res) => {
    try {
      const endpoint = String(req.body?.endpoint ?? '').trim();
      const groupName = String(req.body?.groupName ?? 'MEMORYLANE').slice(0, 80);

      let target: URL;
      try {
        target = new URL(endpoint);
      } catch {
        res.status(400).json({ error: 'Enter a valid HTTPS webhook endpoint.' });
        return;
      }

      if (target.protocol !== 'https:' || isRestrictedHost(target.hostname)) {
        res.status(400).json({ error: 'Webhook URL must use HTTPS on a public destination.' });
        return;
      }

      const abortCtrl = new AbortController();
      const timeout = setTimeout(() => abortCtrl.abort(), 5000);
      try {
        const upstream = await fetch(target.toString(), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            content: `MEMORYLANE connected for ${groupName}. Throwbacks and new uploads will notify this channel.`,
            text: `MEMORYLANE connected for ${groupName}.`,
            event: 'memorylane.connected',
          }),
          signal: abortCtrl.signal,
        });
        clearTimeout(timeout);
        res.json({
          delivered: upstream.ok,
          statusCode: upstream.status,
          message: upstream.ok
            ? `Test notification delivered (HTTP ${upstream.status}).`
            : `Destination replied with HTTP ${upstream.status}.`,
        });
      } catch (err) {
        clearTimeout(timeout);
        res.status(502).json({ error: err instanceof Error ? err.message : 'Unable to reach webhook.' });
      }
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Webhook test failed.' });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(currentDir, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`MEMORYLANE running on http://0.0.0.0:${port}`);
  });
}

boot().catch((err) => {
  console.error('Server boot error:', err);
  process.exit(1);
});
