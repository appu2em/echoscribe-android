import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

async function load(name, window, context = {}) {
  const source = await readFile(new URL('../www/js/' + name + '.js', import.meta.url), 'utf8');
  vm.runInNewContext(source, { window, ...context });
}

test('preserves a saved transcript and the voice preference across reload', async () => {
  const data = new Map();
  const localStorage = {
    getItem: key => data.get(key),
    setItem: (key, value) => data.set(key, value)
  };
  const first = {};
  await load('db', first, { localStorage });
  await load('settings', first, { localStorage });
  const saved = first.EchoscribeDB.save({ title: 'Test', transcript: [{ text: 'Original phrase' }] });
  first.EchoscribeSettings.setVal('autoSpeak', false);
  const second = {};
  await load('db', second, { localStorage });
  await load('settings', second, { localStorage });
  assert.equal(second.EchoscribeDB.getById(saved.id).transcript[0].text, 'Original phrase');
  assert.equal(second.EchoscribeSettings.getVal('autoSpeak'), false);
});

test('storage write failures reach the UI caller', async () => {
  const window = {};
  const localStorage = { getItem: () => null, setItem() { throw new Error('Storage full'); } };
  await load('db', window, { localStorage });
  assert.throws(() => window.EchoscribeDB.save({ transcript: [{ text: 'Original' }] }), /Storage full/);
});

test('normalizes colloquial Tamil input and returns only the native result', async () => {
  let sent;
  const input = '\u0B8E\u0BA9\u0BCD\u0BA9 \u0BAA\u0BA3\u0BCD\u0BA3\u0BBF\u0B9F\u0BCD\u0B9F\u0BC1 \u0B87\u0BB0\u0BC1\u0B95\u0BCD\u0B95?';
  const window = { Capacitor: { Plugins: { VoiceInterpreter: {
    async translate(options) { sent = options; return { text: 'What are you doing?' }; }
  } } } };
  await load('interpreter', window);
  assert.equal(await window.MachanTalkInterpreter.translate(input, 'ta-IN', 'en-IN'), 'What are you doing?');
  assert.notEqual(sent.text, input);
  assert.match(sent.text, /\u0B87\u0BB0\u0BC1\u0B95\u0BCD\u0B95\u0BBF\u0BB1\u0BBE\u0BAF\u0BCD\?$/u);
  assert.equal(sent.to, 'en-IN');
});
