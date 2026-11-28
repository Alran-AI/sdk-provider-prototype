import {
  createOpenAICompatible,
  type OpenAICompatibleProvider,
  type OpenAICompatibleProviderSettings,
} from '@ai-sdk/openai-compatible';

export const DEFAULT_BASE_URL = 'https://ai.ottili.one/v1';
export const DEFAULT_MODEL_ID = 'ottili/werk-1.1';

type CompatibleProvider = ReturnType<typeof createOpenAICompatible>;
export type OttiliChatModel = ReturnType<CompatibleProvider['chatModel']>;

export interface OttiliProvider {
  /** Creates a chat language model. Defaults to ottili/werk-1.1. */
  (modelId?: string): OttiliChatModel;
  /** Creates a chat language model. Defaults to ottili/werk-1.1. */
  chatModel(modelId?: string): OttiliChatModel;
  /** Creates a chat language model. Defaults to ottili/werk-1.1. */
  languageModel(modelId?: string): OttiliChatModel;
  readonly defaultModel: string;
  readonly baseURL: string;
  readonly providerName: 'ottili' | 'alran';
}

export interface OttiliProviderOptions {
  /** API key created in the Alran AI Platform console. Required. */
  apiKey: string;
  /** OpenAI-compatible API base URL. Defaults to https://ai.ottili.one/v1. */
  baseURL?: string;
  /** Model used when the provider is called without an id. Defaults to ottili/werk-1.1. */
  defaultModel?: string;
  /** Additional request headers. These take precedence over the generated Bearer header. */
  headers?: Record<string, string>;
  /** Query parameters added to every request. */
  queryParams?: Record<string, string>;
  /** Custom fetch implementation, useful for proxies, middleware and tests. */
  fetch?: OpenAICompatibleProviderSettings['fetch'];
  /** Ask the gateway to include token usage in the final streaming chunk. Defaults to true. */
  includeUsage?: boolean;
  /** Enable native JSON-schema output only when the target deployment supports it. Defaults to false. */
  supportsStructuredOutputs?: boolean;
  /** Enable multipart content in tool results. Defaults to the upstream provider's behavior (false). */
  supportsMultiPartToolContent?: boolean;
  /** Transform the OpenAI-compatible request body before it is sent. */
  transformRequestBody?: OpenAICompatibleProviderSettings['transformRequestBody'];
  /** Extract provider-specific metadata from responses and streams. */
  metadataExtractor?: OpenAICompatibleProviderSettings['metadataExtractor'];
  /** Declare URL patterns that the model is allowed to fetch. */
  supportedUrls?: OpenAICompatibleProviderSettings['supportedUrls'];
  /** Convert usage when a compatible deployment reports non-standard token counts. */
  convertUsage?: OpenAICompatibleProviderSettings['convertUsage'];
}

function normalizeBaseURL(input: string): string {
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    throw new TypeError('baseURL must be an absolute URL.');
  }

  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new TypeError('baseURL must use HTTPS (HTTP is allowed for loopback development only).');
  }
  if (url.username || url.password || url.search || url.hash) {
    throw new TypeError('baseURL must not contain credentials, query parameters, or a fragment.');
  }

  const hostname = url.hostname.toLowerCase();
  const loopback = hostname === 'localhost'
    || hostname === '127.0.0.1'
    || hostname === '::1'
    || hostname === '[::1]';

  if (url.protocol === 'http:' && !loopback) {
    throw new TypeError('Remote baseURL must use HTTPS. Insecure HTTP is only allowed for localhost development.');
  }

  const pathname = url.pathname.replace(/\/+$/, '');
  return `${url.origin}${pathname}`;
}

function createProvider(
  providerName: 'ottili' | 'alran',
  options: OttiliProviderOptions,
): OttiliProvider {
  if (typeof options.apiKey !== 'string' || options.apiKey.trim().length === 0) {
    throw new TypeError('apiKey is required and must be a non-empty string.');
  }

  const baseURL = normalizeBaseURL(options.baseURL ?? DEFAULT_BASE_URL);
  const defaultModel = options.defaultModel ?? DEFAULT_MODEL_ID;
  if (typeof defaultModel !== 'string' || defaultModel.trim().length === 0) {
    throw new TypeError('defaultModel must be a non-empty model id.');
  }

  const settings: OpenAICompatibleProviderSettings = {
    name: providerName,
    baseURL,
    apiKey: options.apiKey,
    includeUsage: options.includeUsage ?? true,
    ...(options.headers ? { headers: options.headers } : {}),
    ...(options.queryParams ? { queryParams: options.queryParams } : {}),
    ...(options.fetch ? { fetch: options.fetch } : {}),
    ...(options.supportsStructuredOutputs !== undefined
      ? { supportsStructuredOutputs: options.supportsStructuredOutputs }
      : {}),
    ...(options.supportsMultiPartToolContent !== undefined
      ? { supportsMultiPartToolContent: options.supportsMultiPartToolContent }
      : {}),
    ...(options.transformRequestBody
      ? { transformRequestBody: options.transformRequestBody }
      : {}),
    ...(options.metadataExtractor ? { metadataExtractor: options.metadataExtractor } : {}),
    ...(options.supportedUrls ? { supportedUrls: options.supportedUrls } : {}),
    ...(options.convertUsage ? { convertUsage: options.convertUsage } : {}),
  };

  const compatible: OpenAICompatibleProvider = createOpenAICompatible(settings);
  const chatModel = (modelId = defaultModel) => compatible.chatModel(modelId);
  const languageModel = (modelId = defaultModel) => compatible.languageModel(modelId);
  const provider = ((modelId = defaultModel) => chatModel(modelId)) as OttiliProvider;

  Object.defineProperties(provider, {
    chatModel: { value: chatModel, enumerable: true },
    languageModel: { value: languageModel, enumerable: true },
    defaultModel: { value: defaultModel, enumerable: true },
    baseURL: { value: baseURL, enumerable: true },
    providerName: { value: providerName, enumerable: true },
  });

  return provider;
}

/**
 * Create the Ottili AI SDK provider.
 *
 * The returned provider is callable, so `ottili()` creates the default
 * `ottili/werk-1.1` model. Pass a model id to select another model or alias.
 */
export function createOttili(options: OttiliProviderOptions): OttiliProvider {
  return createProvider('ottili', options);
}

/**
 * Create the Alran AI SDK provider.
 *
 * It targets the same OpenAI-compatible AI Platform API while using the
 * `alran` provider-options namespace.
 */
export function createAlran(options: OttiliProviderOptions): OttiliProvider {
  return createProvider('alran', options);
}
