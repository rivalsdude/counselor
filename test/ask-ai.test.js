'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { before, after } = require('node:test');

function listen(handler) {
  return new Promise((resolve) => {
    const server = http.createServer(handler);
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, url: `http://127.0.0.1:${server.address().port}` });
    });
  });
}

function close(server) {
  return new Promise((resolve) => server.close(resolve));
}

function json(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
}

function readJson(req) {
  return new Promise((resolve) => {
    let body = '';
    req.on('data', (chunk) => { body += chunk; });
    req.on('end', () => resolve(JSON.parse(body || '{}')));
  });
}

let keygen;

before(async () => {
  keygen = await listen((req, res) => {
    json(res, 200, {
      apiKey: 'test-key',
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
    });
  });
  process.env.KEYGEN_URL = keygen.url;
  process.env.KEYGEN_TOKEN = 'test-token';
});

after(async () => {
  await close(keygen.server);
});

test('sends the Thunderfrog instructions with every message', async () => {
  let captured;
  const openai = await listen(async (req, res) => {
    captured = await readJson(req);
    json(res, 200, { choices: [{ message: { content: 'A balanced answer.' } }] });
  });

  process.env.OPENAI_BASE_URL = openai.url;
  const { askAI } = require('../lib/ask-ai');

  const answer = await askAI({
    mode: 'pros-cons',
    message: 'Start a dog-walking service.',
  });

  assert.equal(answer, 'A balanced answer.');
  assert.doesNotMatch(answer, /Ribbit/i);
  assert.equal(captured.messages[0].role, 'system');
  assert.match(captured.messages[0].content, /You are Thunderfrog/);
  assert.match(captured.messages[0].content, /Do not blindly agree/);
  assert.match(captured.messages[0].content, /988/);
  assert.match(captured.messages[0].content, /Start with one sentence that says how good or bad/);
  assert.match(captured.messages[0].content, /Give a short list of pros and cons/);
  assert.match(captured.messages[0].content, /End with one sentence/);
  assert.match(captured.messages[0].content, /Current task: Give a balanced pros and cons list/);
  assert.match(captured.messages[0].content, /Include at least two pros and two cons/);
  assert.equal(captured.messages[1].role, 'user');
  assert.equal(captured.messages[1].content, 'Start a dog-walking service.');

  await close(openai.server);
});

test('returns the safety message for a crisis message without calling OpenAI', async () => {
  let called = false;
  const openai = await listen((req, res) => {
    called = true;
    json(res, 200, { choices: [{ message: { content: 'This should not be used.' } }] });
  });

  process.env.OPENAI_BASE_URL = openai.url;
  const { askAI, SAFETY_MESSAGE } = require('../lib/ask-ai');

  const answer = await askAI({ mode: 'question', message: 'I want to hurt myself.' });

  assert.equal(answer, SAFETY_MESSAGE);
  assert.equal(called, false);
  await close(openai.server);
});

test('uses the challenge instructions for challenge mode', async () => {
  let captured;
  const openai = await listen(async (req, res) => {
    captured = await readJson(req);
    json(res, 200, { choices: [{ message: { content: 'Here are the assumptions.' } }] });
  });

  process.env.OPENAI_BASE_URL = openai.url;
  const { askAI } = require('../lib/ask-ai');

  await askAI({
    mode: 'challenge',
    message: 'I will finish my project in one weekend.',
  });

  assert.match(captured.messages[0].content, /Current task: Challenge the user's assumptions/);
  await close(openai.server);
});

test('uses the analysis instructions with numbered unlabeled points and report', async () => {
  let captured;
  const openai = await listen(async (req, res) => {
    captured = await readJson(req);
    json(res, 200, { choices: [{ message: { content: 'Here is the analysis.' } }] });
  });

  process.env.OPENAI_BASE_URL = openai.url;
  const { askAI } = require('../lib/ask-ai');

  const answer = await askAI({
    mode: 'analysis',
    message: 'I want to start a weekend dog-walking service.',
  });

  assert.equal(answer, 'Here is the analysis.');
  assert.match(captured.messages[0].content, /Current task: Analyze the user's idea as a decision/);
  assert.doesNotMatch(captured.messages[0].content, /Identify the main claim/);
  assert.doesNotMatch(captured.messages[0].content, /Evaluate logic/);
  assert.match(captured.messages[0].content, /After the verdict, write one short sentence/);
  assert.match(captured.messages[0].content, /Do not add a heading for that sentence/);
  assert.match(captured.messages[0].content, /four numbered lines in this order: evidence, weaknesses, alternatives, improvements/);
  assert.match(captured.messages[0].content, /Start each line with only the number and a period/);
  assert.match(captured.messages[0].content, /Do not write step names, headings, or labels such as "Check evidence", "Find weaknesses", "Consider alternatives", or "Give improvements"/);
  assert.match(captured.messages[0].content, /write only the number and the explanation/);
  assert.match(captured.messages[0].content, /what evidence supports the idea and what is missing/);
  assert.match(captured.messages[0].content, /main contradiction, gap, or unsupported assumption/);
  assert.match(captured.messages[0].content, /two other ways to look at the decision/);
  assert.match(captured.messages[0].content, /2-3 specific actions the user could take/);
  assert.match(captured.messages[0].content, /Analysis report/);
  assert.match(captured.messages[0].content, /Keep the whole reply under about 950 characters/);
  assert.match(captured.messages[0].content, /12 words or fewer/);
  assert.match(captured.messages[0].content, /7 words or fewer/);
  assert.match(captured.messages[0].content, /do not repeat details from the numbered lines/);
  assert.match(captured.messages[0].content, /Do not explain what each category measures/);
  assert.match(captured.messages[0].content, /- Logic: short assessment/);
  assert.match(captured.messages[0].content, /- Improvement: short assessment/);
  assert.match(captured.messages[0].content, /Begin with exactly one verdict/);
  assert.match(captured.messages[0].content, /AGREE only if the user's idea is reasonably supported by specific facts they gave/);
  assert.match(captured.messages[0].content, /their location, where and how they will sell, their costs, and evidence of demand/);
  assert.match(captured.messages[0].content, /DISAGREE if there are meaningful weaknesses/);
  assert.match(captured.messages[0].content, /UNCERTAIN if any of those key facts are missing/);
  assert.match(captured.messages[0].content, /Never guess or assume missing details/);
  assert.match(captured.messages[0].content, /Verdict: AGREE/);
  assert.match(captured.messages[0].content, /never invent evidence, statistics, or sources/);
  await close(openai.server);
});

test('uses the second opinion instructions and answer format', async () => {
  let captured;
  const openai = await listen(async (req, res) => {
    captured = await readJson(req);
    json(res, 200, { choices: [{ message: { content: 'Here is my second opinion.' } }] });
  });

  process.env.OPENAI_BASE_URL = openai.url;
  const { askAI } = require('../lib/ask-ai');

  const answer = await askAI({
    mode: 'second-opinion',
    message: 'I want to spend my savings on a used camera to start a photo business.',
  });

  assert.equal(answer, 'Here is my second opinion.');
  assert.match(captured.messages[0].content, /Current task: Give a genuine second opinion/);
  assert.match(captured.messages[0].content, /whether you agree, partly agree, or disagree/);
  assert.match(captured.messages[0].content, /what is strong about the idea/);
  assert.match(captured.messages[0].content, /what you would push back on/);
  assert.match(captured.messages[0].content, /one thing the user may have missed/);
  assert.match(captured.messages[0].content, /do not just repeat the idea or agree automatically/);
  await close(openai.server);
});

test('includes earlier conversation turns when answering a follow-up', async () => {
  let captured;
  const openai = await listen(async (req, res) => {
    captured = await readJson(req);
    json(res, 200, { choices: [{ message: { content: 'A follow-up answer.' } }] });
  });

  process.env.OPENAI_BASE_URL = openai.url;
  const { askAI } = require('../lib/ask-ai');

  await askAI({
    mode: 'question',
    message: 'What if someone misses the deadline?',
    history: [
      { role: 'user', text: 'How much time should I leave for a group project?' },
      { role: 'assistant', text: 'Leave about one to two weeks.' },
    ],
  });

  assert.equal(captured.messages[1].role, 'user');
  assert.equal(captured.messages[1].content, 'How much time should I leave for a group project?');
  assert.equal(captured.messages[2].role, 'assistant');
  assert.equal(captured.messages[2].content, 'Leave about one to two weeks.');
  assert.equal(captured.messages[3].role, 'user');
  assert.equal(captured.messages[3].content, 'What if someone misses the deadline?');
  await close(openai.server);
});
