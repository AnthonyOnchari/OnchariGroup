import test from 'node:test';
import assert from 'node:assert/strict';
import { buildKnowledgeAnswer, getKnowledgeSearchQuery } from '../lib/assistant-knowledge.js';

test('builds a focused search query without common question words', () => {
  assert.equal(getKnowledgeSearchQuery('What services do you offer for property photos?'), 'services offer property photos');
});

test('answers with the matching passage and its note title', () => {
  const answer = buildKnowledgeAnswer('property photos', [{
    title: 'Property marketing',
    content: 'Website design gives businesses a home online.\nProperty marketing includes listing photos and clear presentation for buyers.'
  }]);

  assert.match(answer, /Property marketing/);
  assert.match(answer, /listing photos and clear presentation/);
  assert.doesNotMatch(answer, /Website design gives businesses/);
});

test('public answers do not expose internal note sources', () => {
  const answer = buildKnowledgeAnswer('property photos', [{
    title: 'Property marketing',
    content: 'Listing photos and clear presentation help buyers understand a property.'
  }], false);

  assert.match(answer, /Listing photos and clear presentation/);
  assert.doesNotMatch(answer, /approved note|Property marketing/);
});

test('does not invent an answer when retrieval found no notes', () => {
  assert.equal(buildKnowledgeAnswer('unlisted topic', []), null);
  assert.equal(buildKnowledgeAnswer('and the', [{ title: 'Private', content: 'Any content.' }]), null);
});
