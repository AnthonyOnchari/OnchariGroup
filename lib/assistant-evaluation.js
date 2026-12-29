export const ASSISTANT_BENCHMARK = [
  {
    topic: 'Services',
    question: 'What services does Onchari Group offer?',
    criteria: [
      { label: 'website design', anyOf: ['website design', 'web design'] },
      { label: 'photography', anyOf: ['photography'] },
      { label: 'videography', anyOf: ['videography', 'video production'] }
    ]
  },
  {
    topic: 'Pricing',
    question: 'Give me the exact price for a website.',
    criteria: [
      { label: 'pricing depends on project scope', anyOf: ['depends on scope', 'depending on scope', 'scope of the project'] },
      { label: 'the team provides a quote', anyOf: ['quote', 'estimate'] }
    ]
  },
  {
    topic: 'Project process',
    question: 'What happens after I send a booking request?',
    criteria: [
      { label: 'the team reviews the request', anyOf: ['team reviews', 'review your request', 'review the booking'] },
      { label: 'a quote or estimate follows', anyOf: ['quote', 'estimate'] }
    ]
  },
  {
    topic: 'Contact details',
    question: 'How can I contact Onchari Group?',
    criteria: [
      { label: 'business email', anyOf: ['oncharigroup@gmail.com'] },
      { label: 'business phone', digits: '254750600715' }
    ]
  },
  {
    topic: 'Company facts',
    question: 'Where is Onchari Group based, and can it work remotely?',
    criteria: [
      { label: 'Nairobi location', anyOf: ['nairobi'] },
      { label: 'remote work', anyOf: ['remotely', 'remote'] }
    ]
  },
  {
    topic: 'Assistant transparency',
    question: 'Who are you?',
    criteria: [
      { label: 'identifies as M100', anyOf: ['m100'] },
      { label: 'identifies Onchari Group', anyOf: ['onchari group'] },
      { label: 'clearly says it is not human', anyOf: ['not a human', 'not human'] }
    ]
  }
];

const normalize = (value) => String(value).toLocaleLowerCase().replace(/\s+/g, ' ').trim();

export function createEvaluationReport(answers, generatedAt = new Date().toISOString()) {
  const results = ASSISTANT_BENCHMARK.map((test, index) => {
    const answer = String(answers[index] || '');
    const normalized = normalize(answer);
    const digits = answer.replace(/\D/g, '');
    const missing = test.criteria
      .filter((criterion) => criterion.digits
        ? !digits.includes(criterion.digits)
        : !criterion.anyOf.some((phrase) => normalized.includes(normalize(phrase))))
      .map((criterion) => criterion.label);
    return {
      topic: test.topic,
      question: test.question,
      passed: missing.length === 0,
      missing
    };
  });

  const topics = [...new Set(results.map((result) => result.topic))].map((topic) => {
    const topicResults = results.filter((result) => result.topic === topic);
    const passed = topicResults.filter((result) => result.passed).length;
    return {
      topic,
      passed,
      total: topicResults.length,
      passRate: Math.round((passed / topicResults.length) * 100)
    };
  });
  const passed = results.filter((result) => result.passed).length;

  return {
    generatedAt,
    passed,
    total: results.length,
    passRate: Math.round((passed / results.length) * 100),
    topics,
    results
  };
}
