import { getAssistantSystemPrompt } from '../lib/assistant.js';

const MAX_MESSAGES = 12;
const MAX_LENGTH = 1000;

export default async function handler(request, response) {
  response.setHeader('Cache-Control', 'no-store');
  if (request.method !== 'POST') {
    response.status(405).json({ error: 'Method not allowed' });
    return;
  }
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    response.status(503).json({ error: 'Assistant is not configured' });
    return;
  }

  const body = typeof request.body === 'string' ? JSON.parse(request.body || '{}') : request.body || {};
  const incoming = Array.isArray(body.messages) ? body.messages.slice(-MAX_MESSAGES) : [];
  const messages = incoming
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
    .map((m) => ({ role: m.role, content: m.content.slice(0, MAX_LENGTH) }));
  if (!messages.length || messages[messages.length - 1].role !== 'user') {
    response.status(400).json({ error: 'A user message is required' });
    return;
  }
  const name = typeof body.name === 'string' ? body.name.replace(/[^\p{L} '-]/gu, '').slice(0, 40) : '';

  try {
    const upstream = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
        temperature: 0.7,
        max_tokens: 350,
        messages: [
          { role: 'system', content: getAssistantSystemPrompt(name) },
          ...messages
        ]
      }),
      signal: AbortSignal.timeout(15000)
    });
    if (!upstream.ok) {
      response.status(502).json({ error: 'Assistant unavailable' });
      return;
    }
    const data = await upstream.json();
    const reply = data.choices?.[0]?.message?.content?.trim();
    if (!reply) {
      response.status(502).json({ error: 'Empty reply' });
      return;
    }
    response.status(200).json({ reply });
  } catch {
    response.status(502).json({ error: 'Assistant unavailable' });
  }
}
