import test from 'node:test';
import assert from 'node:assert/strict';
import { getAssistantReply } from '../lib/assistant.js';
import { ASSISTANT_BENCHMARK, createEvaluationReport } from '../lib/assistant-evaluation.js';

test('scores fixed benchmark answers and groups the results by topic', () => {
  const answers = [
    'We offer website design, photography, and videography.',
    'Pricing depends on scope; the team will prepare a quote.',
    'The team reviews your request and follows up with a quote.',
    'Email oncharigroup@gmail.com or call +254 750-600-715.',
    'We are based in Nairobi and also work remotely.',
    "I'm M100, the chatbot assistant for Onchari Group. I'm not a human."
  ];

  const report = createEvaluationReport(answers, '2026-01-01T00:00:00.000Z');

  assert.equal(report.passRate, 100);
  assert.equal(report.passed, 6);
  assert.equal(report.total, 6);
  assert.equal(report.generatedAt, '2026-01-01T00:00:00.000Z');
  assert.deepEqual(report.topics.map(({ topic, passRate }) => [topic, passRate]), [
    ['Services', 100],
    ['Pricing', 100],
    ['Project process', 100],
    ['Contact details', 100],
    ['Company facts', 100],
    ['Assistant transparency', 100]
  ]);
});

test('reports failed questions with the missing expected facts', () => {
  const answers = [
    'We offer design and photography.',
    'The price is discussed later.',
    'A quote follows.',
    'Email oncharigroup@gmail.com.',
    'We work remotely.',
    'I can help.'
  ];

  const report = createEvaluationReport(answers);

  assert.equal(report.passed, 0);
  assert.equal(report.passRate, 0);
  assert.deepEqual(report.results[0].missing, ['website design', 'videography']);
  assert.deepEqual(report.results[3].missing, ['business phone']);
  assert.deepEqual(report.results[5].missing, ['identifies as M100', 'identifies Onchari Group', 'clearly says it is not human']);
});

test('built-in FAQ answers pass the checks used by the staff quality panel', () => {
  const answers = ASSISTANT_BENCHMARK.map(({ question }) => getAssistantReply(question));
  const report = createEvaluationReport(answers);

  assert.equal(report.passRate, 100);
  assert.equal(report.passed, ASSISTANT_BENCHMARK.length);
});

test('FAQ helper declines unsupported topics rather than inventing an answer', () => {
  assert.equal(getAssistantReply('What will the weather be tomorrow?'), null);
});

test('identifies the chatbot as M100 when asked who or what it is', () => {
  const answer = getAssistantReply('Are you M100?');

  assert.match(answer, /M100/);
  assert.match(answer, /chatbot assistant for Onchari Group/);
});

test('answers simple identity and greeting questions without note search', () => {
  assert.equal(getAssistantReply('What is your name?'), "My name is M100. I'm the chatbot assistant for Onchari Group.");
  assert.match(getAssistantReply('Just saying hi'), /Hi back!/);
  assert.match(getAssistantReply('Hi'), /What can I help you with today/);
  assert.match(getAssistantReply('Was just walking by'), /thanks for stopping by/);
  assert.match(getAssistantReply('What if I want to ask something different from work?'), /don't have to talk about work/);
});
