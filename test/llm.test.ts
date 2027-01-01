import assert from 'node:assert/strict';
import { createServer, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { clientFor } from '../src/internal/modules/llm/service.ts';

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const event = (data: object | string) => `data: ${typeof data === 'string' ? data : JSON.stringify(data)}\n\n`;

/** A provider that answers the n-th request with the n-th reply. */
async function provider(protocol: string, replies: ((res: ServerResponse) => Promise<void> | void)[]) {
  const bodies: Record<string, unknown>[] = [];
  const server = createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    bodies.push(JSON.parse(body));
    await replies[bodies.length - 1](res);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const notices: string[] = [];
  const base_url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const client = clientFor({ protocol, base_url, model: 'm', secret: 's' }, { notice: (line) => notices.push(line) });
  return { client, bodies, notices, close: () => server.close() };
}

const toolInput = JSON.stringify({ content: 'const teks = "gunung “Merapi” 🌋";\n' });
const anthropicStart =
  event({ type: 'message_start', message: { usage: { input_tokens: 5000, output_tokens: 0 } } }) +
  event({ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }) +
  event({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'Baik' } }) +
  event({ type: 'content_block_start', index: 1, content_block: { type: 'tool_use', id: 't1', name: 'write_file', input: {} } }) +
  event({ type: 'content_block_delta', index: 1, delta: { type: 'input_json_delta', partial_json: toolInput.slice(0, 20) } });
const anthropicEnd =
  event({ type: 'content_block_delta', index: 1, delta: { type: 'input_json_delta', partial_json: toolInput.slice(20) } }) +
  event({
    type: 'message_delta',
    delta: { stop_reason: 'tool_use' },
    usage: { input_tokens: 2, cache_read_input_tokens: 100, cache_creation_input_tokens: 50, output_tokens: 30 }
  }) +
  event({ type: 'message_stop' });
const expected = {
  text: 'Baik',
  calls: [{ id: 't1', name: 'write_file', input: JSON.parse(toolInput) }],
  truncated: false,
  usage: { in: 152, out: 30 }
};

test('anthropic: a slow reply is streamed and reassembled from arbitrary chunks', async () => {
  const { client, bodies, close } = await provider('anthropic', [
    async (res) => {
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      res.write(': keepalive\n');
      // Seven bytes at a time cuts through lines and multi-byte characters.
      const bytes = Buffer.from(anthropicStart + anthropicEnd);
      for (let at = 0; at < bytes.length; at += 7) {
        res.write(bytes.subarray(at, at + 7));
        await pause(0);
      }
      res.end();
    }
  ]);
  const reply = await client.send('system', [{ role: 'user', text: 'hai' }]);
  close();
  assert.equal(bodies[0].stream, true);
  assert.deepEqual(reply, expected);
});

test('anthropic: a reply that breaks off or reports an error is retried, never half used', async () => {
  const { client, notices, close } = await provider('anthropic', [
    (res) => void res.writeHead(200, { 'content-type': 'text/event-stream' }).end(anthropicStart),
    (res) =>
      void res
        .writeHead(200, { 'content-type': 'text/event-stream' })
        .end(anthropicStart + event({ type: 'error', error: { type: 'overloaded_error', message: 'Overloaded' } })),
    (res) => void res.writeHead(200, { 'content-type': 'text/event-stream' }).end(anthropicStart + anthropicEnd)
  ]);
  const reply = await client.send('system', [{ role: 'user', text: 'hai' }]);
  close();
  assert.deepEqual(reply, expected);
  assert.equal(notices.length, 2);
  assert.match(notices[1], /Overloaded/);
});

test('openai: parallel tool calls are reassembled by index', async () => {
  const delta = (value: object, finish_reason: string | null = null) => event({ choices: [{ delta: value, finish_reason }] });
  const { client, bodies, close } = await provider('openai', [
    (res) =>
      void res
        .writeHead(200, { 'content-type': 'text/event-stream' })
        .end(
          delta({ role: 'assistant', content: 'Baik' }) +
            delta({ tool_calls: [{ index: 0, id: 'a', function: { name: 'web_search', arguments: '{"que' } }] }) +
            delta({ tool_calls: [{ index: 1, id: 'b', function: { name: 'web_fetch', arguments: '{"url":"u"}' } }] }) +
            delta({ tool_calls: [{ index: 0, function: { arguments: 'ry":"q"}' } }] }) +
            delta({}, 'tool_calls') +
            event({ choices: [], usage: { prompt_tokens: 9, completion_tokens: 4 } }) +
            event('[DONE]')
        )
  ]);
  const reply = await client.send('system', [{ role: 'user', text: 'hai' }]);
  close();
  assert.equal(bodies[0].stream, true);
  assert.deepEqual(reply, {
    text: 'Baik',
    calls: [
      { id: 'a', name: 'web_search', input: { query: 'q' } },
      { id: 'b', name: 'web_fetch', input: { url: 'u' } }
    ],
    truncated: false,
    usage: { in: 9, out: 4 }
  });
});

test('a gateway timeout page is reported by its title, not its markup', async () => {
  const page = '<!DOCTYPE html>\n<html><head><title>route.example | 524: A timeout occurred</title></head></html>';
  const { client, notices, close } = await provider('anthropic', [
    (res) => void res.writeHead(524, { 'content-type': 'text/html' }).end(page),
    (res) => void res.writeHead(200, { 'content-type': 'text/event-stream' }).end(anthropicStart + anthropicEnd)
  ]);
  await client.send('system', [{ role: 'user', text: 'hai' }]);
  close();
  assert.match(notices[0], /524: A timeout occurred/);
  assert.doesNotMatch(notices[0], /DOCTYPE/);
});

test('cancelling the job drops a request that is still waiting for the model', async () => {
  let cancelled = false;
  const server = createServer((_req, res) => void res.writeHead(200, { 'content-type': 'text/event-stream' }).write(': keepalive\n'));
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base_url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const client = clientFor({ protocol: 'anthropic', base_url, model: 'm', secret: 's' }, { shouldAbort: () => cancelled });
  setTimeout(() => (cancelled = true), 200);
  const started = Date.now();
  await assert.rejects(client.send('system', [{ role: 'user', text: 'hai' }]), /dibatalkan/);
  assert.ok(Date.now() - started < 4000);
  server.closeAllConnections();
  server.close();
});

test('anthropic: user messages keep wire format without images and place image blocks before text', async () => {
  const { client, bodies, close } = await provider('anthropic', [
    (res) => void res.writeHead(200, { 'content-type': 'text/event-stream' }).end(anthropicStart + anthropicEnd),
    (res) => void res.writeHead(200, { 'content-type': 'text/event-stream' }).end(anthropicStart + anthropicEnd)
  ]);
  await client.send('system', [{ role: 'user', text: 'hai' }]);
  await client.send('system', [
    {
      role: 'user',
      text: 'cek',
      images: [
        { mediaType: 'image/jpeg', base64: 'AAA=' },
        { mediaType: 'image/png', base64: 'BBB=' }
      ]
    }
  ]);
  close();
  assert.deepEqual(bodies[0].messages, [{ role: 'user', content: [{ type: 'text', text: 'hai' }] }]);
  assert.deepEqual(bodies[1].messages, [
    {
      role: 'user',
      content: [
        { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: 'AAA=' } },
        { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'BBB=' } },
        { type: 'text', text: 'cek' }
      ]
    }
  ]);
});

test('openai: user messages keep string content without images and use image_url data URLs with images', async () => {
  const ok =
    event({ choices: [{ delta: { role: 'assistant', content: 'ok' }, finish_reason: 'stop' }] }) +
    event({ choices: [], usage: { prompt_tokens: 1, completion_tokens: 1 } }) +
    event('[DONE]');
  const { client, bodies, close } = await provider('openai', [
    (res) => void res.writeHead(200, { 'content-type': 'text/event-stream' }).end(ok),
    (res) => void res.writeHead(200, { 'content-type': 'text/event-stream' }).end(ok)
  ]);
  await client.send('system', [{ role: 'user', text: 'hai' }]);
  await client.send('system', [
    {
      role: 'user',
      text: 'cek',
      images: [{ mediaType: 'image/jpeg', base64: 'AAA=' }]
    }
  ]);
  close();
  assert.deepEqual(bodies[0].messages, [
    { role: 'system', content: 'system' },
    { role: 'user', content: 'hai' }
  ]);
  assert.deepEqual(bodies[1].messages, [
    { role: 'system', content: 'system' },
    {
      role: 'user',
      content: [
        { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,AAA=' } },
        { type: 'text', text: 'cek' }
      ]
    }
  ]);
});
