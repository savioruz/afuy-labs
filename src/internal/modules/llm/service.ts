// Minimal tool-calling clients for the two protocols the studio supports. Replies are streamed
// although the agent loop only needs the finished one: a proxy such as Cloudflare drops a request
// that stays silent for about two minutes, and writing a whole file can take longer than that.
import { parseJson } from '../../shared/json.ts';
import { pageTitle } from '../research/html.ts';
import { AppError } from '../../shared/errors.ts';
import { t } from '../../shared/i18n.ts';
import type { LlmClient, LlmEndpoint, Message, Reply } from './model.ts';
import { readEvents } from './sse.ts';

const MAX_RETRIES = 3;
const TIMEOUT_RETRIES = 1;
/** Longest whole reply. Silence is no signal: keep-alives hide a model that hangs behind its gateway. */
const REPLY_MS = Number(process.env.STUDIO_LLM_TIMEOUT_MS) || 420_000;
const WATCH_MS = 1000;
/** A request that is still running is mentioned this often, so a slow model does not look stuck. */
const PROGRESS_MS = 60_000;
const MAX_TOKENS = Number(process.env.STUDIO_LLM_MAX_TOKENS) || 16_000;
const TEMPERATURE = 0.3;

export interface LlmHooks {
  notice?: (line: string) => void;
  /** Polled while a reply is pending, so a cancelled job does not wait for the model. */
  shouldAbort?: () => boolean;
}

/** Pick the client from the provider protocol, never from the model name. */
export function clientFor(endpoint: LlmEndpoint, hooks: LlmHooks = {}): LlmClient {
  return endpoint.protocol === 'anthropic' ? anthropicClient(endpoint, hooks) : openAIClient(endpoint, hooks);
}

/** A failure that another attempt may not have. */
class TransientError extends Error {}

/**
 * POST and read the streamed reply, with retries: rate limits, server errors, dropped or
 * incomplete streams, plus one stalled request. A retry starts the reply over.
 */
async function stream<T>(
  url: string,
  headers: Record<string, string>,
  body: object,
  read: (events: AsyncIterable<T>) => Promise<Reply>,
  hooks: LlmHooks
): Promise<Reply> {
  const { notice = () => {}, shouldAbort = () => false } = hooks;
  let timeouts = 0;
  for (let attempt = 1; ; attempt += 1) {
    if (shouldAbort()) throw new AppError('errors.llm.cancelled');
    let reason: string;
    const cancel = new AbortController();
    const watch = setInterval(() => {
      if (shouldAbort()) cancel.abort();
    }, WATCH_MS);
    let minutes = 0;
    const progress = setInterval(() => notice(t('errors.llm.progress', { minutes: (minutes += 1) })), PROGRESS_MS);
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'text/event-stream', ...headers },
        body: JSON.stringify({ ...body, stream: true }),
        signal: AbortSignal.any([cancel.signal, AbortSignal.timeout(REPLY_MS)])
      });
      if (res.ok && res.body) return await read(readEvents<T>(res.body));
      const text = await res.text().catch(() => '');
      reason = `LLM ${res.status}: ${pageTitle(text) || text.slice(0, 500)}`;
      if (res.status !== 429 && res.status < 500) throw new Error(reason);
    } catch (error) {
      if (cancel.signal.aborted) throw new AppError('errors.llm.cancelled');
      if (error instanceof Error && error.name === 'TimeoutError') {
        timeouts += 1;
        reason = t('errors.llm.timeout', { seconds: REPLY_MS / 1000 });
        if (timeouts > TIMEOUT_RETRIES) throw new AppError('errors.llm.timeout', { seconds: REPLY_MS / 1000 });
      } else if (error instanceof TransientError || error instanceof TypeError || (error instanceof Error && 'code' in error)) {
        reason = error.message;
      } else {
        throw error;
      }
    } finally {
      clearInterval(watch);
      clearInterval(progress);
    }
    if (attempt > MAX_RETRIES) throw new Error(reason);
    notice(t('errors.llm.retry', { reason: reason.split('\n')[0].slice(0, 160), attempt, max: MAX_RETRIES }));
    await new Promise((resolve) => setTimeout(resolve, 1500 * attempt));
  }
}

/** A stream can break off without an error; its half-written file must not be taken for a reply. */
const brokenOff = () => new TransientError(t('errors.llm.broken'));

interface ChatChunk {
  choices?: {
    finish_reason?: string | null;
    delta?: { content?: string | null; tool_calls?: { index: number; id?: string; function?: { name?: string; arguments?: string } }[] };
  }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number } | null;
  error?: { message?: string };
}

async function readChat(events: AsyncIterable<ChatChunk>): Promise<Reply> {
  const calls: { id: string; name: string; json: string }[] = [];
  let text = '';
  let finish: string | null = null;
  let usage: ChatChunk['usage'] = null;
  for await (const { choices, usage: counted, error } of events) {
    if (error) throw new TransientError(t('errors.llm.streamError', { message: error.message ?? t('errors.llm.streamUnknown') }));
    usage = counted ?? usage;
    const choice = choices?.[0];
    finish = choice?.finish_reason ?? finish;
    text += choice?.delta?.content ?? '';
    for (const part of choice?.delta?.tool_calls ?? []) {
      const call = (calls[part.index] ??= { id: `call_${part.index}`, name: '', json: '' });
      call.id = part.id || call.id;
      call.name ||= part.function?.name ?? '';
      call.json += part.function?.arguments ?? '';
    }
  }
  if (!finish) throw brokenOff();
  return {
    text,
    calls: calls
      .filter((call) => call.name)
      .map(({ id, name, json }) => ({ id, name, input: parseJson<Record<string, unknown>>(json, {}) })),
    truncated: finish === 'length',
    usage: { in: usage?.prompt_tokens ?? 0, out: usage?.completion_tokens ?? 0 }
  };
}

/** OpenAI-compatible chat completions with function tools. */
function openAIClient({ base_url, model, secret }: LlmEndpoint, hooks: LlmHooks): LlmClient {
  const base = base_url.replace(/\/+$/, '');
  const url = base.endsWith('/chat/completions') ? base : `${base}/chat/completions`;
  const toWire = (message: Message) => {
    if (message.role === 'user') {
      if (!message.images?.length) return { role: 'user', content: message.text };
      const parts: object[] = message.images.map((image) => ({
        type: 'image_url',
        image_url: { url: `data:${image.mediaType};base64,${image.base64}` }
      }));
      if (message.text) parts.push({ type: 'text', text: message.text });
      return { role: 'user', content: parts };
    }
    if (message.role === 'tool') return { role: 'tool', tool_call_id: message.callId, content: message.content };
    const calls = message.calls.map((call) => ({
      id: call.id,
      type: 'function',
      function: { name: call.name, arguments: JSON.stringify(call.input) }
    }));
    return { role: 'assistant', content: message.text || null, ...(calls.length ? { tool_calls: calls } : {}) };
  };
  return {
    send(system, messages, tools = []) {
      return stream(
        url,
        { authorization: `Bearer ${secret}` },
        {
          model,
          messages: [{ role: 'system', content: system }, ...messages.map(toWire)],
          temperature: TEMPERATURE,
          max_tokens: MAX_TOKENS,
          stream_options: { include_usage: true },
          ...(tools.length
            ? {
                tools: tools.map(({ name, description, parameters }) => ({
                  type: 'function',
                  function: { name, description, parameters }
                })),
                tool_choice: 'auto'
              }
            : {})
        },
        readChat,
        hooks
      );
    }
  };
}

interface AnthropicUsage {
  input_tokens?: number;
  cache_read_input_tokens?: number;
  cache_creation_input_tokens?: number;
  output_tokens?: number;
}

type AnthropicEvent =
  | { type: 'message_start'; message: { usage?: AnthropicUsage } }
  | { type: 'content_block_start'; index: number; content_block: { type: string; text?: string; id?: string; name?: string } }
  | { type: 'content_block_delta'; index: number; delta: { text?: string; partial_json?: string } }
  | { type: 'message_delta'; delta: { stop_reason?: string | null }; usage?: AnthropicUsage }
  | { type: 'message_stop' | 'content_block_stop' | 'ping' }
  | { type: 'error'; error: { message?: string } };

async function readMessage(events: AsyncIterable<AnthropicEvent>): Promise<Reply> {
  const blocks: { type: string; id: string; name: string; text: string; json: string }[] = [];
  let usage: AnthropicUsage = {};
  let stopReason: string | null | undefined;
  let complete = false;
  for await (const event of events) {
    if (event.type === 'error')
      throw new TransientError(t('errors.llm.streamError', { message: event.error.message ?? t('errors.llm.streamUnknown') }));
    if (event.type === 'message_start') usage = { ...event.message.usage };
    if (event.type === 'content_block_start') {
      const { type, id = '', name = '', text = '' } = event.content_block;
      blocks[event.index] = { type, id, name, text, json: '' };
    }
    if (event.type === 'content_block_delta') {
      blocks[event.index].text += event.delta.text ?? '';
      blocks[event.index].json += event.delta.partial_json ?? '';
    }
    if (event.type === 'message_delta') {
      stopReason = event.delta.stop_reason;
      usage = { ...usage, ...event.usage };
    }
    if (event.type === 'message_stop') complete = true;
  }
  if (!complete) throw brokenOff();
  return {
    text: blocks
      .filter((block) => block.type === 'text' && block.text)
      .map((block) => block.text)
      .join('\n'),
    calls: blocks
      .filter((block) => block.type === 'tool_use')
      .map(({ id, name, json }) => ({ id, name, input: parseJson<Record<string, unknown>>(json, {}) })),
    truncated: stopReason === 'max_tokens',
    // input_tokens leaves out whatever went through the prompt cache.
    usage: {
      in: (usage.input_tokens ?? 0) + (usage.cache_read_input_tokens ?? 0) + (usage.cache_creation_input_tokens ?? 0),
      out: usage.output_tokens ?? 0
    }
  };
}

interface AnthropicTurn {
  role: 'user' | 'assistant';
  content: object[];
}

/** Anthropic Messages API with tool_use blocks. */
function anthropicClient({ base_url, model, secret }: LlmEndpoint, hooks: LlmHooks): LlmClient {
  const base = base_url.replace(/\/+$/, '').replace(/\/messages$/, '');
  const url = `${base.endsWith('/v1') ? base : `${base}/v1`}/messages`;
  return {
    send(system, messages, tools = []) {
      const turns: AnthropicTurn[] = [];
      for (const message of messages) {
        const role = message.role === 'assistant' ? 'assistant' : 'user';
        const content: object[] = [];
        if (message.role === 'user' && message.images?.length) {
          for (const image of message.images) {
            content.push({
              type: 'image',
              source: { type: 'base64', media_type: image.mediaType, data: image.base64 }
            });
          }
        }
        if (message.role === 'tool') content.push({ type: 'tool_result', tool_use_id: message.callId, content: message.content });
        else if (message.text) content.push({ type: 'text', text: message.text });
        if (message.role === 'assistant')
          content.push(...message.calls.map(({ id, name, input }) => ({ type: 'tool_use', id, name, input })));
        // Results of parallel calls, and a note that follows them, belong to one user turn.
        const last = turns.at(-1);
        if (last?.role === role) last.content.push(...content);
        else if (content.length) turns.push({ role, content });
      }
      return stream(
        url,
        { 'x-api-key': secret, 'anthropic-version': '2023-06-01' },
        {
          model,
          system,
          messages: turns,
          max_tokens: MAX_TOKENS,
          temperature: TEMPERATURE,
          ...(tools.length
            ? { tools: tools.map(({ name, description, parameters }) => ({ name, description, input_schema: parameters })) }
            : {})
        },
        readMessage,
        hooks
      );
    }
  };
}
