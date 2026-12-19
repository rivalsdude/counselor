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
  assert.match(captured.messages[0].content, /Never disagree just for the sake of disagreeing/);
  assert.match(captured.messages[0].content, /Agree when the user's reasoning is strong/);
  assert.match(captured.messages[0].content, /Disagree respectfully when the reasoning is weak/);
  assert.match(captured.messages[0].content, /Identify unsupported claims, contradictions, weak assumptions, and possible logical fallacies only when they are actually present/);
  assert.match(captured.messages[0].content, /Distinguish facts, opinions, and assumptions/);
  assert.match(captured.messages[0].content, /Separate the claim \(what the user believes\), the reasoning \(why they believe it\), and the evidence/);
  assert.match(captured.messages[0].content, /Do not evaluate or score an argument that was not provided/);
  assert.match(captured.messages[0].content, /meaningful counterargument/);
  assert.match(captured.messages[0].content, /Each part of a reply should add useful, different information/);
  assert.match(captured.messages[0].content, /Admit when you do not have enough information/);
  assert.match(captured.messages[0].content, /Do not invent specific statistics, names, or sources/);
  assert.match(captured.messages[0].content, /988/);
  assert.match(captured.messages[0].content, /Start with one sentence that says how good or bad/);
  assert.match(captured.messages[0].content, /Give a short list of pros and cons/);
  assert.match(captured.messages[0].content, /End with one sentence/);
  assert.match(captured.messages[0].content, /Current task: Give a balanced pros and cons list/);
  assert.match(captured.messages[0].content, /Include at least two pros and two cons/);
  assert.doesNotMatch(captured.messages[0].content, /Thinking report/);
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

test('uses the challenge instructions and Thinking Report rules', async () => {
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
  assert.match(captured.messages[0].content, /First follow the reasoning gate/);
  assert.match(captured.messages[0].content, /name 3 to 5 assumptions/);
  assert.match(captured.messages[0].content, /Before evaluating or scoring anything, check whether the user gave reasoning/);
  assert.match(captured.messages[0].content, /If the user gave only a claim, opinion, or decision without explaining why, do NOT give a verdict, numbered lines, or a Thinking report, and do NOT assign a reasoning quality score/);
  assert.match(captured.messages[0].content, /What are your reasons\? Share facts or examples that support them/);
  assert.match(captured.messages[0].content, /treat both together as the argument/);
  assert.match(captured.messages[0].content, /All 15 report lines are required: do not skip, merge, or rename any line/);
  assert.match(captured.messages[0].content, /When reasoning is provided, end with a section called "Thinking report" and write nothing after it/);
  assert.match(captured.messages[0].content, /Confidence: High, Medium, or Low/);
  assert.match(captured.messages[0].content, /Reasoning quality: <score>\/5 — <rubric label>/);
  assert.match(captured.messages[0].content, /Claim:/);
  assert.match(captured.messages[0].content, /Reasoning:/);
  assert.match(captured.messages[0].content, /Evidence:/);
  assert.match(captured.messages[0].content, /Strengths:/);
  assert.match(captured.messages[0].content, /Weaknesses:/);
  assert.match(captured.messages[0].content, /Hidden assumptions:/);
  assert.match(captured.messages[0].content, /Evidence evaluation:/);
  assert.match(captured.messages[0].content, /Counterargument:/);
  assert.match(captured.messages[0].content, /Logical fallacy check:/);
  assert.match(captured.messages[0].content, /Suggestions for improvement:/);
  assert.match(captured.messages[0].content, /What supports it:/);
  assert.match(captured.messages[0].content, /What is missing:/);
  assert.match(captured.messages[0].content, /What could change it:/);
  assert.match(captured.messages[0].content, /5 = Strong: clear reasoning with specific, relevant evidence/);
  assert.match(captured.messages[0].content, /4 = Mostly strong/);
  assert.match(captured.messages[0].content, /3 = Mixed/);
  assert.match(captured.messages[0].content, /2 = Weak/);
  assert.match(captured.messages[0].content, /1 = Unsupported: a reason is stated but it is circular/);
  assert.match(captured.messages[0].content, /Score reasoning quality ONLY when the user provided actual reasoning/);
  assert.match(captured.messages[0].content, /Explain every score by naming the rubric label and giving a specific reason from the argument/);
  assert.match(captured.messages[0].content, /rubric-based judgment, not a scientific measurement/);
  assert.match(captured.messages[0].content, /Keep Claim, Reasoning, and Evidence separate/);
  assert.match(captured.messages[0].content, /Evidence evaluation must judge the given evidence instead of repeating the Evidence line/);
  assert.match(captured.messages[0].content, /Counterargument must give a meaningful opposing perspective specific to this argument/);
  assert.match(captured.messages[0].content, /Logical fallacy check must name a specific unsupported claim, contradiction, weak assumption, or possible fallacy only when it is actually present/);
  assert.match(captured.messages[0].content, /Each report field must add a different useful point; do not repeat the same criticism or wording across fields/);
  assert.match(captured.messages[0].content, /Never give confidence percentages/);
  assert.match(captured.messages[0].content, /Keep each report line to 15 words or fewer/);
  assert.doesNotMatch(captured.messages[0].content, /Always include the numeric Reasoning quality score/);
  assert.doesNotMatch(captured.messages[0].content, /Logical reasoning:/);
  assert.doesNotMatch(captured.messages[0].content, /Alternative perspectives:/);
  assert.doesNotMatch(captured.messages[0].content, /Analysis report/);
  await close(openai.server);
});

test('uses the analysis instructions with numbered unlabeled points and Thinking Report', async () => {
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
  assert.match(captured.messages[0].content, /Current task: Analyze the user's claim or decision as an argument/);
  assert.match(captured.messages[0].content, /First follow the reasoning gate/);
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
  assert.match(captured.messages[0].content, /meaningful opposing perspective and why someone might reasonably disagree/);
  assert.match(captured.messages[0].content, /2-3 specific actions the user could take/);
  assert.match(captured.messages[0].content, /Keep your answer before the Thinking report under about 800 characters/);
  assert.match(captured.messages[0].content, /12 words or fewer/);
  assert.match(captured.messages[0].content, /Then write one short sentence naming the best next step/);
  assert.match(captured.messages[0].content, /When reasoning is given, begin with exactly one verdict/);
  assert.match(captured.messages[0].content, /AGREE only if the user's claim is reasonably supported by specific reasoning and evidence or facts they gave/);
  assert.match(captured.messages[0].content, /their location, where and how they will sell, their costs, and evidence of demand/);
  assert.match(captured.messages[0].content, /DISAGREE if there are meaningful weaknesses/);
  assert.match(captured.messages[0].content, /UNCERTAIN if key facts or evidence are missing/);
  assert.match(captured.messages[0].content, /Never guess or assume missing details/);
  assert.match(captured.messages[0].content, /Verdict: AGREE/);
  assert.match(captured.messages[0].content, /never invent evidence, statistics, or sources/);
  assert.match(captured.messages[0].content, /Before evaluating or scoring anything, check whether the user gave reasoning/);
  assert.match(captured.messages[0].content, /do NOT assign a reasoning quality score/);
  assert.match(captured.messages[0].content, /All 15 report lines are required: do not skip, merge, or rename any line/);
  assert.match(captured.messages[0].content, /When reasoning is provided, end with a section called "Thinking report" and write nothing after it/);
  assert.match(captured.messages[0].content, /Confidence: High, Medium, or Low/);
  assert.match(captured.messages[0].content, /Reasoning quality: <score>\/5 — <rubric label>/);
  assert.match(captured.messages[0].content, /Claim:/);
  assert.match(captured.messages[0].content, /Reasoning:/);
  assert.match(captured.messages[0].content, /Evidence:/);
  assert.match(captured.messages[0].content, /Strengths:/);
  assert.match(captured.messages[0].content, /Weaknesses:/);
  assert.match(captured.messages[0].content, /Hidden assumptions:/);
  assert.match(captured.messages[0].content, /Evidence evaluation:/);
  assert.match(captured.messages[0].content, /Counterargument:/);
  assert.match(captured.messages[0].content, /Logical fallacy check:/);
  assert.match(captured.messages[0].content, /Suggestions for improvement:/);
  assert.match(captured.messages[0].content, /What supports it:/);
  assert.match(captured.messages[0].content, /What is missing:/);
  assert.match(captured.messages[0].content, /What could change it:/);
  assert.match(captured.messages[0].content, /5 = Strong: clear reasoning with specific, relevant evidence/);
  assert.match(captured.messages[0].content, /Score reasoning quality ONLY when the user provided actual reasoning/);
  assert.match(captured.messages[0].content, /Explain every score by naming the rubric label and giving a specific reason from the argument/);
  assert.match(captured.messages[0].content, /rubric-based judgment, not a scientific measurement/);
  assert.match(captured.messages[0].content, /Keep Claim, Reasoning, and Evidence separate/);
  assert.match(captured.messages[0].content, /Each report field must add a different useful point; do not repeat the same criticism or wording across fields/);
  assert.match(captured.messages[0].content, /Never give confidence percentages/);
  assert.match(captured.messages[0].content, /Keep each report line to 15 words or fewer/);
  assert.doesNotMatch(captured.messages[0].content, /Always include the numeric Reasoning quality score/);
  assert.doesNotMatch(captured.messages[0].content, /Logical reasoning:/);
  assert.doesNotMatch(captured.messages[0].content, /Alternative perspectives:/);
  assert.doesNotMatch(captured.messages[0].content, /Analysis report/);
  await close(openai.server);
});

test('defaults to Ask a question mode without report rules', async () => {
  let captured;
  const openai = await listen(async (req, res) => {
    captured = await readJson(req);
    json(res, 200, { choices: [{ message: { content: 'Here is a direct answer.' } }] });
  });

  process.env.OPENAI_BASE_URL = openai.url;
  const { askAI } = require('../lib/ask-ai');

  const answer = await askAI({ message: 'What should I do next?' });

  assert.equal(answer, 'Here is a direct answer.');
  assert.match(captured.messages[0].content, /Current task: Answer the user's question accurately and safely/);
  assert.doesNotMatch(captured.messages[0].content, /Thinking report/);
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
  assert.doesNotMatch(captured.messages[0].content, /Thinking report/);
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
