import test from 'node:test';
import assert from 'node:assert/strict';
import {prefersPortuguese} from '../src/locale.js';

test('any Portuguese browser preference selects Brazilian Portuguese', () => {
  for (const tag of ['pt', 'pt-BR', 'pt-PT', 'PT-ao']) assert.ok(prefersPortuguese(['en-US', tag]));
  for (const languages of [[], ['en-GB'], ['es', 'ptx']]) assert.equal(prefersPortuguese(languages), false);
});
