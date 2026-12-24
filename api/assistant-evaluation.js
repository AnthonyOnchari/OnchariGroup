import { createClient } from '@supabase/supabase-js';
import { getAssistantSystemPrompt } from '../lib/assistant.js';
import { ASSISTANT_BENCHMARK, createEvaluationReport } from '../lib/assistant-evaluation.js';

async function authorizeStaff(request) {
  const authorization = request.headers.authorization || '';
  const tokenMatch = authorization.match(/^Bearer\s+(\S+)$/i);
  if (!tokenMatch) return { error: 'Staff sign-in required', status: 401 };

  const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
  const supabaseAnonKey = process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseAnonKey) {
    return { error: 'Staff verification is not configured', status: 503 };
  }

  const client = createClient(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${tokenMatch[1]}` } }
  });
  const { data: userData, error: userError } = await client.auth.getUser(tokenMatch[1]);
  if (userError || !userData.user) return { error: 'Staff sign-in required', status: 401 };

  const { data: profile, error: profileError } = await client
    .from('profiles')
    .select('role')
    .eq('id', userData.user.id)
    .maybeSingle();
  if (profileError) return { error: 'Could not verify staff access', status: 503 };
  if (profile?.role !== 'staff') return { error: 'Staff access only', status: 403 };
  return { authorized: true };
}

export default async function handler(request, response) {
  response.setHeader('Cache-Control', 'no-store');
  if (request.method !== 'POST') {
    response.status(405).json({ error: 'Method not allowed' });
    return;
  }

  try {
    const authorization = await authorizeStaff(request);
    if (!authorization.authorized) {
      response.status(authorization.status).json({ error: authorization.error });
      return;
    }

    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      response.status(503).json({ error: 'Assistant is not configured' });
      return;
    }

    const answers = await Promise.all(ASSISTANT_BENCHMARK.map(async ({ question }) => {
      const upstream = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({
          model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
          temperature: 0,
          max_tokens: 220,
          messages: [
            { role: 'system', content: getAssistantSystemPrompt() },
            { role: 'user', content: question }
          ]
        }),
        signal: AbortSignal.timeout(20000)
      });
      if (!upstream.ok) throw new Error('Assistant evaluation request failed');
      const data = await upstream.json();
      const answer = data.choices?.[0]?.message?.content?.trim();
      if (!answer) throw new Error('Assistant evaluation returned an empty answer');
      return answer;
    }));

    response.status(200).json(createEvaluationReport(answers));
  } catch (error) {
    console.error('Assistant evaluation failed:', error);
    response.status(502).json({ error: 'Could not complete the assistant evaluation. Try again shortly.' });
  }
}
