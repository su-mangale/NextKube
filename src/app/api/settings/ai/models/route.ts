import { NextRequest, NextResponse } from 'next/server';
import { AUTH_COOKIE_NAME, verifySessionToken } from '@/server/jwt';
import { listProviderModels } from '@/server/ai-diagnostics';
import { AiProviderType } from '@/shared/types/dashboard.types';

const VALID_PROVIDERS: AiProviderType[] = ['gemini', 'openai', 'anthropic', 'openai-compatible'];

export async function POST(req: NextRequest) {
  const token = req.cookies.get(AUTH_COOKIE_NAME)?.value;
  if (!token) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const user = await verifySessionToken(token);
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const provider: AiProviderType = VALID_PROVIDERS.includes(body?.provider)
      ? body.provider
      : 'gemini';

    const result = await listProviderModels({
      provider,
      apiKey: typeof body?.apiKey === 'string' ? body.apiKey : undefined,
      baseUrl: body?.baseUrl ? String(body.baseUrl) : undefined,
    });

    return NextResponse.json(result, { status: result.success ? 200 : 400 });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, models: [], error: err?.message || 'Failed to discover models.' },
      { status: 400 }
    );
  }
}
