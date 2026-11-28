# Ottili AI SDK Provider

A first-party [Vercel AI SDK](https://ai-sdk.dev) provider for the OpenAI-compatible API exposed by **Alran AI Platform** and **Ottili AI Platform**.

The provider uses Vercel's official `@ai-sdk/openai-compatible` implementation for request serialization, streaming, tool calls, errors, and AI SDK model interfaces. It adds Ottili defaults and a small, typed factory API.

## Requirements

- Node.js 22 or newer.
- Vercel AI SDK 7.
- Zod 3.25.76+ or 4.1.8+ (required by the OpenAI-compatible provider runtime).
- An API key from the Alran AI Platform / Ottili AI Platform console.

## Install

```bash
pnpm add ai zod @alran/sdk
```

Or with npm:

```bash
npm install ai zod @alran/sdk
```

## Quick start

```ts
import { generateText } from 'ai';
import { createOttili } from '@alran/sdk';

const ottili = createOttili({
  apiKey: process.env.OTTILI_API_KEY!,
});

const result = await generateText({
  model: ottili(),
  prompt: 'Explain what an OpenAI-compatible API is in two sentences.',
});

console.log(result.text);
```

By default, the provider calls `https://ai.ottili.one/v1` and uses `ottili/werk-1.1`.

## Alran factory

Use `createAlran` when you want the provider-options namespace to be `alran` instead of `ottili`:

```ts
import { generateText } from 'ai';
import { createAlran } from '@alran/sdk';

const alran = createAlran({
  apiKey: process.env.ALRAN_API_KEY!,
});

const result = await generateText({
  model: alran(),
  prompt: 'Write a concise release note.',
});
```

Both factories use the same AI Platform API and model catalogue. The difference is the provider name used for AI SDK `providerOptions`.

## Choose a model

```ts
const werk = ottili('ottili/werk-1.1');
const automatic = ottili('ottili/auto');
```

The provider does not rewrite model ids. It sends the id you choose to the platform, which resolves supported Ottili and Alran aliases.

## Streaming

```ts
import { streamText } from 'ai';

const result = streamText({
  model: ottili(),
  prompt: 'Give me a short explanation of token streaming.',
});

for await (const text of result.textStream) {
  process.stdout.write(text);
}

const usage = await result.usage;
console.log('\nTokens:', usage.totalTokens);
```

Streaming usage is requested by default with `stream_options.include_usage`. Set `includeUsage: false` only when your deployment does not return the OpenAI usage chunk.

## Tool calling

```ts
import { generateText, tool } from 'ai';
import { z } from 'zod';

const result = await generateText({
  model: ottili(),
  prompt: 'Look up the weather in Berlin.',
  tools: {
    getWeather: tool({
      description: 'Get the current weather for a city.',
      inputSchema: z.object({
        city: z.string(),
      }),
      execute: async ({ city }) => ({ city, forecast: 'Example forecast' }),
    }),
  },
});

console.log(result.toolCalls);
console.log(result.steps);
```

Function definitions and model tool calls use the OpenAI Chat Completions format. Tools with an `execute` function run in the calling application, as controlled by the AI SDK.

## Reasoning effort

Werk accepts `none`, `low`, `medium`, or `high` reasoning effort. Pass it under the factory's provider name:

```ts
const result = await generateText({
  model: ottili(),
  prompt: 'Compare the two approaches.',
  providerOptions: {
    ottili: {
      reasoningEffort: 'high',
    },
  },
});
```

With `createAlran`, use `providerOptions.alran` instead.

## Configuration

`createOttili` and `createAlran` accept:

| Option | Default | Description |
| --- | --- | --- |
| `apiKey` | required | Platform API key. |
| `baseURL` | `https://ai.ottili.one/v1` | OpenAI-compatible API base URL. |
| `defaultModel` | `ottili/werk-1.1` | Model used by `provider()`, `provider.chatModel()`, and `provider.languageModel()`. |
| `headers` | — | Additional headers, applied after the generated Bearer header. |
| `queryParams` | — | Query parameters appended to every request. |
| `fetch` | global fetch | Custom fetch implementation for middleware, proxies, or tests. |
| `includeUsage` | `true` | Request usage in the final streaming chunk. |
| `supportsStructuredOutputs` | `false` | Enable native JSON-schema output only for a deployment that supports it. |
| `supportsMultiPartToolContent` | `false` | Enable multipart tool-result content when supported by the deployment. |
| `transformRequestBody` | — | Transform the OpenAI-compatible request body. |
| `metadataExtractor` | — | Extract platform-specific response and stream metadata. |
| `supportedUrls` | — | Declare supported URL patterns for model content. |
| `convertUsage` | — | Convert non-standard OpenAI-compatible usage payloads. |

Remote endpoints must use HTTPS. Plain HTTP is allowed for loopback development URLs such as `http://127.0.0.1:18406/v1` and `http://localhost:18406/v1`. Base URLs must not contain credentials, query parameters, or fragments; use `headers` and `queryParams` for those.

## Supported API surface

This package currently exposes chat language models:

- Text generation.
- Streaming text generation and usage.
- OpenAI function/tool calling.
- Text and image inputs supported by the platform.
- Werk reasoning-effort options.
- Custom headers, query parameters, fetch, and request-body transforms.

This package intentionally does not expose embeddings, legacy text completions, image generation, audio, or the Responses API as AI SDK model factories. Those capabilities are not part of this provider's current chat-model contract.

Native JSON-schema structured output is disabled by default. The current platform chat contract accepts `text` and `json_object` response formats; do not enable `supportsStructuredOutputs` unless the target deployment has added and verified JSON-schema support.

## Local development

```bash
pnpm install
pnpm verify
pnpm pack:check
```

The test suite uses a mocked fetch implementation and does not send requests to the live platform or require a real API key.

## License

MIT

## Publishing

Releases are published from version tags through the GitHub Actions workflow
`.github/workflows/publish.yml`. The tag must match the package version, for
example `v0.1.0` for package version `0.1.0`. The workflow runs the full
verification suite before publishing `@alran/sdk` to the public npm registry.

Publishing uses npm Trusted Publishing (GitHub Actions OIDC), not a stored
write token. Before the first automated release, the package must first exist
on npm and a package maintainer must configure the trusted publisher in the
npm package settings with:

- Provider: GitHub Actions
- Organization: `Alran-AI`
- Repository: `sdk`
- Workflow filename: `publish.yml`

The initial package creation requires an npm account with publish access. Do
not create a placeholder version just to establish the OIDC relationship; the
first real release should be published intentionally. After the package exists
and the trusted publisher is configured, pushing a matching `v*` tag runs the
verified OIDC release workflow. The public GitHub repository is required for
npm provenance attestations.
