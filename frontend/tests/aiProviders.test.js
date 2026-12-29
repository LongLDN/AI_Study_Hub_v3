import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { aiProviders, resolveAiProvider } from '../src/utils/aiProviders.js';

test('each provider name and alias maps to its own bundled SVG', () => {
  for (const item of aiProviders) {
    for (const provider of [item.id, item.name, ...(item.aliases || [])]) {
      assert.equal(resolveAiProvider({ provider }), item);
    }
    const url = new URL('../src/assets/ai-providers/' + item.id + '.svg', import.meta.url);
    assert.match(readFileSync(url, 'utf8'), /^<svg/);
  }
});

test('match model family before provider and hostname, regardless of protocol', () => {
  const logo = model => resolveAiProvider(model)?.id;
  assert.equal(logo({provider:'Open Router', modelID:'openai/gpt-4o'}), 'openai');
  assert.equal(logo({provider:'OPENAI-compatible', baseURL:'https://api.groq.com/openai/v1'}), 'groq');
  assert.equal(logo({provider:'Grok'}), 'xai');
  assert.equal(logo({provider:'Grok',icon:'moonshot'}), 'xai');
  assert.equal(logo({provider:'Grok',icon:'https://example.org/icon.svg'}), 'xai');
  assert.equal(logo({baseURL:'https://my.openai.azure.com/'}), 'azure');
  assert.equal(logo({baseURL:'https://notopenrouter.ai'}), undefined);
  assert.equal(logo({baseURL:'https://api.openai.com.example.org'}), undefined);
  assert.equal(logo({modelID:'gemini-3.6-flash'}), 'gemini');
  assert.equal(logo({provider:'Private',modelID:'gpt-4o', protocol:'openai-chat'}), 'openai');
  assert.equal(logo({baseURL:'draft', provider:'Unknown'}), undefined);
});
