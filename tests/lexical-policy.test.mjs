import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chooseCandidate, contextUsage, listSourceSenses, previewMeaning } from '../learning/lexical-policy.mjs';
import { tokenizeFrench } from '../learning/reader.mjs';

const candidate = (word, pos, form = '', flags = {}) => ({ node: { word, pos }, form, ...flags });
function usageIn(phrase, word) {
  const tokens = tokenizeFrench(phrase);
  return contextUsage(tokens, tokens.findIndex(t => t.raw === word));
}

test('distinguishes mathematical critique from film review and abstains outside known constructions', () => {
  const math = usageIn('Déterminer les points critiques de la fonction.', 'critiques');
  const film = usageIn('Je lis une critique de film.', 'critique');
  assert.equal(math?.key, 'critique|ADJ');
  assert.match(math.zh, /临界点/);
  assert.equal(film?.key, 'critique|NOM');
  assert.equal(film.sense, '2');
  assert.equal(usageIn('critique', 'critique'), null);
  assert.equal(usageIn('Je regarde les points. Critiques après le cours.', 'Critiques'), null);
});

test('chooses the grammar of a phrase, never infers a sense from position or rank alone', () => {
  const candidates = [candidate('critique', 'NOM', 'critiques'), candidate('critique', 'ADJ', 'critiques')];
  const usage = usageIn('Les points critiques sont là.', 'critiques');
  assert.equal(chooseCandidate({ candidates, usage, posHint: 'NOM', surface: 'critiques' }).index, 1);
  assert.deepEqual(chooseCandidate({ candidates, surface: 'critiques' }), { index: -1, usage: null });
  assert.deepEqual(chooseCandidate({ candidates, surface: 'critiques', posHint: 'ADJ' }), { index: 1, usage: null });
  assert.equal(chooseCandidate({ candidates: [candidate('fruit','NOM', '', { component:true })], surface: 'mot-fruit' }).index, -1);
});

test('knows information vs know-how, permission vs obtained result, and derivative vocabulary', () => {
  assert.equal(usageIn('Je sais la réponse.', 'sais')?.sense, '1');
  assert.equal(usageIn('Je sais nager.', 'sais')?.sense, '3');
  assert.equal(usageIn('Je connais Fribourg.', 'connais')?.sense, '1');
  assert.equal(usageIn('J’ai obtenu l’autorisation.', 'obtenu')?.key, 'obtenir|VER');
  assert.equal(usageIn('Je peux accéder au dossier.', 'accéder')?.key, 'accéder|VER');
  assert.equal(usageIn('Je peux accéder à sa demande.', 'accéder')?.sense, '3');
  assert.equal(usageIn('C’est une fonction dérivable.', 'fonction')?.sense, '6');
});

test('selects linked source definitions by source identifiers; retains alternatives and marks unaligned translations', () => {
  const groups = [{ entry: 2, senses: [{ number:'2', definition:'other entry' }] },
    { entry: 1, senses: [{ number:'1', definition:'first' }, { number:'2', definition:'matched' }] }];
  assert.equal(listSourceSenses(groups, { entry:1, sense:'2' })[0].definition, 'matched');
  assert.equal(listSourceSenses(groups, { entry:3, sense:'2' })[0].definition, 'other entry');
  assert.equal(previewMeaning({ gloss:'临界' }, { language:'zh' }), null);
  assert.equal(previewMeaning({ gloss:'临界' }, { language:'zh', includeUnaligned:true }).kind, 'unaligned');
  assert.equal(previewMeaning({ gloss:'测试' }, { language:'fr', includeUnaligned:true }), null);
  assert.equal(previewMeaning({ personal:true, gloss:'Un exemple' }, { language:'fr' }).kind, 'personal');
  assert.equal(previewMeaning({}, { language:'zh', curated:{ zh:'评论' } }).kind, 'curated');
});
