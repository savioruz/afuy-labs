import assert from 'node:assert/strict';
import { test } from 'node:test';
import { translate, translator, type MessageKey } from '../src/lib/i18n/index.ts';
import { LOCALES, DEFAULT_LOCALE } from '../src/lib/i18n/locales.ts';
import en from '../src/lib/i18n/messages/en.ts';
import id from '../src/lib/i18n/messages/id.ts';
import { KIND_LABEL_KEYS_FOR_TESTS } from './helpers/i18n-keys.ts';

test('both catalogues define exactly the same keys, none empty', () => {
  assert.deepEqual(Object.keys(en).sort(), Object.keys(id).sort());
  for (const locale of LOCALES) {
    const catalog = locale === 'en' ? en : id;
    for (const [key, value] of Object.entries(catalog)) assert.ok(value.trim(), `${locale}: ${key} is empty`);
  }
});

test('translation fills parameters and falls back to the default locale for an unknown one', () => {
  assert.equal(translate('id', 'video.usage.tokensValue', { in: 10, out: 3 }), '10 masuk / 3 keluar');
  assert.equal(translate('en', 'video.usage.tokensValue', { in: 10, out: 3 }), '10 in / 3 out');
  assert.equal(translate('en', 'niches.ok.addTopics', { n: 4 }), '4 topics added.');
  const fallback = translate('xx' as never, 'nav.dashboard');
  assert.equal(fallback, translate(DEFAULT_LOCALE, 'nav.dashboard'));
  assert.equal(translator('en')('nav.settings'), 'Settings');
});

test('every dynamic key prefix covers the values the UI can produce', () => {
  for (const kind of KIND_LABEL_KEYS_FOR_TESTS.kinds) assert.ok((`provider.kind.${kind}` as MessageKey) in id, kind);
  for (const protocol of KIND_LABEL_KEYS_FOR_TESTS.protocols) assert.ok((`provider.protocol.${protocol}` as MessageKey) in id, protocol);
  for (const status of KIND_LABEL_KEYS_FOR_TESTS.statuses) assert.ok((`status.${status}` as MessageKey) in id, status);
  for (const status of KIND_LABEL_KEYS_FOR_TESTS.topicStatuses) assert.ok((`niches.status.${status}` as MessageKey) in id, status);
  for (const locale of LOCALES) assert.ok((`locale.${locale}` as MessageKey) in id, locale);
});
