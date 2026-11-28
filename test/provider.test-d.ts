import { generateText } from 'ai';
import { createAlran, createOttili } from '../src/index.js';

const ottili = createOttili({ apiKey: 'typecheck-only' });
const werk = ottili();
const alternate = ottili.chatModel('ottili/auto');

void generateText({ model: werk, prompt: 'Hello from Werk.' });
void generateText({ model: alternate, prompt: 'Use the automatic router.' });

const alran = createAlran({ apiKey: 'typecheck-only' });
void generateText({
  model: alran(),
  prompt: 'Use the Alran provider namespace.',
  providerOptions: {
    alran: { reasoningEffort: 'high' },
  },
});

// The API key is required at the type level.
// @ts-expect-error apiKey is required
createOttili({});
