import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const source = await readFile(new URL('../www/js/speech.js', import.meta.url), 'utf8');

test('recognition keeps partials live and commits finals once across pause and stop', async () => {
  const callbacks = {};
  let started, stopCount = 0;
  const window = { Capacitor: { Plugins: { SpeechRecognition: {
    addListener(name, fn) { callbacks[name] = fn; },
    async available() { return { available: true }; },
    async checkPermissions() { return { speechRecognition: 'granted' }; },
    async start(options) { started(options); },
    async stop() { stopCount++; }
  } } } };
  vm.runInNewContext(source, { window, setTimeout, clearTimeout, setInterval, clearInterval });
  const speech = window.EchoscribeSpeech;
  const phrases = [];
  const partials = [];
  speech.setListener('onPartial', text => partials.push(text));
  speech.setListener('onPhrase', text => phrases.push(text));
  try {
    let first = new Promise(resolve => { started = resolve; });
    await speech.start('ta-IN', true);
    const options = await first;
    assert.equal(options.language, 'ta-IN');
    const event = { echoSessionId: options.echoSessionId, matches: ['hello'] };
    callbacks.partialResults(event);
    assert.deepEqual(partials, ['hello']);
    callbacks.echoFinal(event);
    callbacks.echoFinal(event);
    assert.deepEqual(phrases, ['Hello.']);
    await speech.pause();
    assert.equal(stopCount, 1);
    assert.equal(speech.isListening(), true);
    const next = new Promise(resolve => { started = resolve; });
    speech.resume();
    assert.notEqual((await next).echoSessionId, options.echoSessionId);
    await speech.stop();
    callbacks.partialResults(event);
    assert.equal(partials.at(-1), '');
    assert.equal(speech.isListening(), false);
    assert.equal(stopCount, 2);
  } finally {
    await speech.stop();
  }
});

test('Stop invalidates Start while microphone permission is pending', async () => {
  const nextTick = () => new Promise(resolve => setImmediate(resolve));
  let grant;
  const window = { Capacitor: { Plugins: { SpeechRecognition: {
    addListener() {},
    async available() { return { available: true }; },
    async checkPermissions() { return { speechRecognition: 'prompt' }; },
    requestPermissions() { return new Promise(resolve => { grant = resolve; }); },
    start() { assert.fail('Stale Start should not reopen the microphone'); },
    async stop() {}
  } } } };
  vm.runInNewContext(source, { window, setTimeout, clearTimeout, setInterval, clearInterval });
  const speech = window.EchoscribeSpeech;
  const start = speech.start('en-IN');
  await nextTick();
  await speech.stop();
  grant({ speechRecognition: 'granted' });
  await start;
  await nextTick();
  assert.equal(speech.isListening(), false);
});
