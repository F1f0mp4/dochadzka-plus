import 'server-only';

// Minimal client for Gemini's Interactions API (POST /v1beta/interactions). Newer Gemini models
// are not served on the older generateContent endpoint for new API keys, and gemini-2.5-flash is
// closed to new users.

/**
 * The model Google points new users to (gemini-2.5-flash is closed to new API keys). Override with
 * GEMINI_MODEL / STT_GEMINI_MODEL; model ids change often, so check Google's model list when this
 * one is retired.
 */
export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';

export const INTERACTIONS_URL = 'https://generativelanguage.googleapis.com/v1beta/interactions';

export type InteractionPart =
  { type: 'text'; text: string } | { type: 'audio'; data: string; mime_type: string };

export type InteractionRequest = {
  apiKey: string;
  model: string;
  systemInstruction?: string;
  input: string | InteractionPart[];
  /** JSON Schema (lowercase types) the reply must match; the reply is then JSON text. */
  schema: object;
  maxOutputTokens?: number;
  /** Waits before each retry of a 429/503 reply ("high demand" is common and short-lived). */
  retryDelaysMs?: number[];
};

export type InteractionReply = {
  status: string;
  /** Text of the last model_output step. */
  text: string;
  usage: { inputTokens: number; outputTokens: number };
};

/** A non-2xx reply, or a request that never reached Google. status 0 = network error. */
export class InteractionHttpError extends Error {
  constructor(
    readonly status: number,
    readonly detail: string,
    readonly retryAfterSec: number | null = null,
  ) {
    super(`Gemini Interactions API ${status || 'request failed'}: ${detail.slice(0, 300)}`);
  }
}

type RawInteraction = {
  status?: string;
  steps?: { type?: string; content?: { type?: string; text?: string }[] }[];
  usage?: {
    total_input_tokens?: number;
    total_output_tokens?: number;
    total_thought_tokens?: number;
  };
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function createInteraction(req: InteractionRequest): Promise<InteractionReply> {
  const body = JSON.stringify({
    model: req.model,
    // Do not keep lesson material or recordings on Google's side after the reply.
    store: false,
    ...(req.systemInstruction ? { system_instruction: req.systemInstruction } : {}),
    input: req.input,
    generation_config: { max_output_tokens: req.maxOutputTokens ?? 16000 },
    response_format: { type: 'text', mime_type: 'application/json', schema: req.schema },
  });
  const delays = req.retryDelaysMs ?? [];

  for (let attempt = 0; ; attempt++) {
    let res: Response;
    try {
      res = await fetch(INTERACTIONS_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': req.apiKey },
        body,
      });
    } catch (e) {
      throw new InteractionHttpError(0, String(e));
    }
    if (res.ok) return parse((await res.json()) as RawInteraction);

    const detail = await res.text();
    const retryable = res.status === 429 || res.status === 503;
    if (retryable && attempt < delays.length) {
      await sleep(delays[attempt]!);
      continue;
    }
    throw new InteractionHttpError(
      res.status,
      detail,
      Number(res.headers.get('retry-after')) || null,
    );
  }
}

function parse(raw: RawInteraction): InteractionReply {
  const outputs = (raw.steps ?? []).filter((s) => s.type === 'model_output');
  const last = outputs[outputs.length - 1];
  const text = (last?.content ?? [])
    .filter((c) => c.type === 'text')
    .map((c) => c.text ?? '')
    .join('');
  return {
    status: raw.status ?? 'unknown',
    text,
    usage: {
      inputTokens: raw.usage?.total_input_tokens ?? 0,
      outputTokens: (raw.usage?.total_output_tokens ?? 0) + (raw.usage?.total_thought_tokens ?? 0),
    },
  };
}

/** True when Google rejected the key itself (missing, invalid or not allowed). */
export function isKeyError(e: InteractionHttpError) {
  return (
    e.status === 401 || e.status === 403 || /API_KEY_INVALID|API key not valid/i.test(e.detail)
  );
}
