import test from 'node:test';
import assert from 'node:assert/strict';
import { generateText, streamText, tool } from 'ai';
import { z } from 'zod';
import {
  createAlran,
  createOttili,
  DEFAULT_BASE_URL,
  DEFAULT_MODEL_ID,
} from '../dist/index.js';

const TEST_API_KEY = 'test-key-not-valid';
const jsonResponse = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { 'content-type': 'application/json' },
});

function completion(content = 'Hello from Werk') {
  return {
    id: 'chatcmpl-test',
    object: 'chat.completion',
    created: 1_800_000_000,
    model: DEFAULT_MODEL_ID,
    choices: [{
      index: 0,
      message: { role: 'assistant', content },
      finish_reason: 'stop',
    }],
    usage: { prompt_tokens: 9, completion_tokens: 4, total_tokens: 13 },
  };
}

test('exports the production endpoint and Werk model as defaults', () => {
  const provider = createOttili({ apiKey: TEST_API_KEY });

  assert.equal(DEFAULT_BASE_URL, 'https://ai.ottili.one/v1');
  assert.equal(DEFAULT_MODEL_ID, 'ottili/werk-1.1');
  assert.equal(provider.baseURL, DEFAULT_BASE_URL);
  assert.equal(provider.defaultModel, DEFAULT_MODEL_ID);
  assert.equal(provider.providerName, 'ottili');
  assert.equal(provider().modelId, DEFAULT_MODEL_ID);
  assert.equal(provider.chatModel().modelId, DEFAULT_MODEL_ID);
  assert.equal(provider.languageModel('ottili/auto').modelId, 'ottili/auto');
});

test('generates text through AI SDK 7 using Bearer auth and the OpenAI chat endpoint', async () => {
  let request;
  const provider = createOttili({
    apiKey: TEST_API_KEY,
    fetch: async (input, init) => {
      request = { url: String(input), init, body: JSON.parse(String(init?.body)) };
      return jsonResponse(completion());
    },
  });

  const result = await generateText({
    model: provider(),
    prompt: 'Say hello.',
  });

  assert.equal(result.text, 'Hello from Werk');
  assert.equal(request.url, 'https://ai.ottili.one/v1/chat/completions');
  const headers = new Headers(request.init.headers);
  assert.equal(headers.get('authorization'), `Bearer ${TEST_API_KEY}`);
  assert.equal(headers.get('content-type'), 'application/json');
  assert.equal(request.body.model, DEFAULT_MODEL_ID);
  assert.deepEqual(request.body.messages, [{ role: 'user', content: 'Say hello.' }]);
});

test('supports explicit model ids, query parameters, and custom headers', async () => {
  let request;
  const provider = createOttili({
    apiKey: TEST_API_KEY,
    baseURL: 'https://gateway.example.test/custom/v1/',
    queryParams: { tenant: 'research' },
    headers: { 'x-client': 'ottili-sdk-test' },
    fetch: async (input, init) => {
      request = { url: String(input), init, body: JSON.parse(String(init?.body)) };
      return jsonResponse(completion());
    },
  });

  await generateText({ model: provider('ottili/auto'), prompt: 'Use the router.' });

  assert.equal(request.url, 'https://gateway.example.test/custom/v1/chat/completions?tenant=research');
  assert.equal(new Headers(request.init.headers).get('x-client'), 'ottili-sdk-test');
  assert.equal(request.body.model, 'ottili/auto');
});

test('maps reasoningEffort provider options to the OpenAI-compatible reasoning_effort field', async () => {
  let body;
  const provider = createOttili({
    apiKey: TEST_API_KEY,
    fetch: async (_input, init) => {
      body = JSON.parse(String(init?.body));
      return jsonResponse(completion());
    },
  });

  await generateText({
    model: provider(),
    prompt: 'Think carefully.',
    providerOptions: {
      ottili: { reasoningEffort: 'high' },
    },
  });

  assert.equal(body.reasoning_effort, 'high');
});

test('includes usage in streaming requests and consumes OpenAI SSE chunks', async () => {
  let requestBody;
  const events = [
    {
      id: 'chatcmpl-stream',
      object: 'chat.completion.chunk',
      created: 1_800_000_000,
      model: DEFAULT_MODEL_ID,
      choices: [{ index: 0, delta: { role: 'assistant' }, finish_reason: null }],
    },
    {
      id: 'chatcmpl-stream',
      object: 'chat.completion.chunk',
      created: 1_800_000_000,
      model: DEFAULT_MODEL_ID,
      choices: [{ index: 0, delta: { content: 'Hello' }, finish_reason: null }],
    },
    {
      id: 'chatcmpl-stream',
      object: 'chat.completion.chunk',
      created: 1_800_000_000,
      model: DEFAULT_MODEL_ID,
      choices: [{ index: 0, delta: {}, finish_reason: 'stop' }],
      usage: { prompt_tokens: 7, completion_tokens: 1, total_tokens: 8 },
    },
  ];
  const payload = `${events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join('')}data: [DONE]\n\n`;

  const provider = createOttili({
    apiKey: TEST_API_KEY,
    fetch: async (_input, init) => {
      requestBody = JSON.parse(String(init?.body));
      return new Response(payload, {
        status: 200,
        headers: { 'content-type': 'text/event-stream; charset=utf-8' },
      });
    },
  });

  const result = streamText({ model: provider(), prompt: 'Stream hello.' });
  assert.equal(await result.text, 'Hello');
  assert.deepEqual(requestBody.stream_options, { include_usage: true });
  assert.equal((await result.usage).totalTokens, 8);
});

test('forwards tool definitions and returns tool calls', async () => {
  let requestBody;
  const provider = createOttili({
    apiKey: TEST_API_KEY,
    fetch: async (_input, init) => {
      requestBody = JSON.parse(String(init?.body));
      return jsonResponse({
        ...completion(null),
        choices: [{
          index: 0,
          message: {
            role: 'assistant',
            content: null,
            tool_calls: [{
              id: 'call_lookup',
              type: 'function',
              function: {
                name: 'lookup',
                arguments: JSON.stringify({ city: 'Berlin' }),
              },
            }],
          },
          finish_reason: 'tool_calls',
        }],
      });
    },
  });

  const result = await generateText({
    model: provider(),
    prompt: 'Look up Berlin.',
    tools: {
      lookup: tool({
        description: 'Look up a city.',
        inputSchema: z.object({ city: z.string() }),
      }),
    },
  });

  assert.equal(requestBody.tools[0].function.name, 'lookup');
  assert.equal(result.toolCalls[0].toolName, 'lookup');
  assert.deepEqual(result.toolCalls[0].input, { city: 'Berlin' });
});

test('createAlran uses the alran provider-options namespace', async () => {
  let requestBody;
  const provider = createAlran({
    apiKey: TEST_API_KEY,
    fetch: async (_input, init) => {
      requestBody = JSON.parse(String(init?.body));
      return jsonResponse(completion());
    },
  });

  assert.equal(provider.providerName, 'alran');
  await generateText({
    model: provider(),
    prompt: 'Use the Alran provider.',
    providerOptions: {
      alran: { reasoningEffort: 'medium' },
    },
  });
  assert.equal(requestBody.reasoning_effort, 'medium');
});

test('requires a non-empty API key and rejects insecure remote URLs', () => {
  assert.throws(() => createOttili({ apiKey: '' }), /apiKey is required/);
  assert.throws(() => createOttili({ apiKey: 'key', baseURL: 'http://example.test/v1' }), /HTTPS/);
  assert.throws(() => createOttili({ apiKey: 'key', baseURL: 'https://user:pass@example.test/v1' }), /credentials/);
  assert.throws(() => createOttili({ apiKey: 'key', baseURL: 'https://example.test/v1?token=hidden' }), /query parameters/);
  assert.doesNotThrow(() => createOttili({ apiKey: 'key', baseURL: 'http://127.0.0.1:18406/v1' }));
  assert.doesNotThrow(() => createOttili({ apiKey: 'key', baseURL: 'http://localhost:18406/v1' }));
});

test('preserves API errors as AI SDK errors without changing the configured base URL', async () => {
  const provider = createOttili({
    apiKey: TEST_API_KEY,
    fetch: async () => jsonResponse({
      error: {
        message: 'The API key is invalid.',
        type: 'authentication_error',
        code: 'invalid_api_key',
      },
    }, 401),
  });

  await assert.rejects(
    generateText({ model: provider(), prompt: 'This request must fail.' }),
    /invalid_api_key|API key is invalid/i,
  );
});

test('passes image input through the OpenAI-compatible multimodal message format', async () => {
  let requestBody;
  const provider = createOttili({
    apiKey: TEST_API_KEY,
    fetch: async (_input, init) => {
      requestBody = JSON.parse(String(init?.body));
      return jsonResponse(completion('The image was received.'));
    },
  });

  const result = await generateText({
    model: provider(),
    messages: [{
      role: 'user',
      content: [
        { type: 'text', text: 'Describe this image.' },
        { type: 'file', data: Uint8Array.of(137, 80, 78, 71), mediaType: 'image/png' },
      ],
    }],
  });

  assert.equal(result.text, 'The image was received.');
  const content = requestBody.messages[0].content;
  assert.equal(content[0].type, 'text');
  assert.equal(content[1].type, 'image_url');
  assert.match(content[1].image_url.url, /^data:image\/png;base64,/);
});

test('allows streaming usage to be disabled for compatible deployments', async () => {
  let requestBody;
  const payload = [
    { id: 'chatcmpl-no-usage', object: 'chat.completion.chunk', created: 1_800_000_000, model: DEFAULT_MODEL_ID, choices: [{ index: 0, delta: { content: 'Done' }, finish_reason: null }] },
    { id: 'chatcmpl-no-usage', object: 'chat.completion.chunk', created: 1_800_000_000, model: DEFAULT_MODEL_ID, choices: [{ index: 0, delta: {}, finish_reason: 'stop' }] },
  ].map((event) => `data: ${JSON.stringify(event)}\n\n`).join('') + 'data: [DONE]\n\n';

  const provider = createOttili({
    apiKey: TEST_API_KEY,
    includeUsage: false,
    fetch: async (_input, init) => {
      requestBody = JSON.parse(String(init?.body));
      return new Response(payload, { headers: { 'content-type': 'text/event-stream' } });
    },
  });

  const result = streamText({ model: provider(), prompt: 'Complete without usage.' });
  assert.equal(await result.text, 'Done');
  assert.equal(requestBody.stream_options, undefined);
});
