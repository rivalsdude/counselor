// All browser saving lives here. Swap this file for a database later.
// Keep the original keys so chats saved before the Thunderfrog rename still open.
const STORAGE_KEY = 'counselor.conversations.v1';
const LEGACY_KEY = 'counselor.ideas.v1';
const SOUND_KEY = 'thunderfrog.sound.v1';
const MODE_KEYS = new Set([
  'pros-cons',
  'second-opinion',
  'challenge',
  'analysis',
  'risks',
  'question',
]);

const SAMPLE_CONVERSATIONS = [
  {
    id: 'sample-dog-walking',
    title: 'Start a weekend dog-walking service',
    mode: 'pros-cons',
    minutesAgo: 125,
    messages: [
      {
        role: 'user',
        minutesAgo: 125,
        text: 'I want to start a weekend dog-walking service in my neighborhood.',
      },
      {
        role: 'assistant',
        minutesAgo: 123,
        text: 'This could work well for a small weekend service, but only if you plan for safety and trust.\n\n- Pro: You know the neighborhood and can start with people nearby.\n- Pro: Weekend walks fit around school.\n- Con: Neighbors may worry about hiring a student they do not know well.\n- Con: A lost dog or a bite would be serious.\n\nNext step: Write a one-page plan with prices, walk times, and a parent-approved safety rule, then ask two neighbors for honest feedback.',
      },
    ],
  },
  {
    id: 'sample-science-project',
    title: 'Finish my science project in one weekend',
    mode: 'challenge',
    minutesAgo: 1565,
    messages: [
      {
        role: 'user',
        minutesAgo: 1565,
        text: 'I plan to finish my science project in one weekend because I work best under pressure.',
      },
      {
        role: 'assistant',
        minutesAgo: 1562,
        text: 'This plan might work for a small project, but it is risky for a science project that needs research or experiments.\n\n- Assumption: You will find all the materials nearby. Test: Check the store or school lab today.\n- Assumption: The experiment will work on the first try. Test: Run a small practice trial this week.\n- Assumption: You will have the whole weekend free. Test: Put the hours on your calendar and ask your family to keep them open.\n\nNext step: Finish the research and materials before the weekend, then use the weekend only for building and checking.',
      },
    ],
  },
  {
    id: 'sample-headphones',
    title: 'Lend my friend my expensive headphones',
    mode: 'risks',
    minutesAgo: 4325,
    messages: [
      {
        role: 'user',
        minutesAgo: 4325,
        text: 'I want to lend my friend my expensive headphones for a school trip.',
      },
      {
        role: 'assistant',
        minutesAgo: 4321,
        text: 'Lending the headphones is a kind idea, but expensive items are easy to lose or damage on a school trip.\n\n- Risk: They could be left on the bus. Reduce it: Agree that they stay in a labeled case inside your friend’s backpack.\n- Risk: They could break and be expensive to replace. Reduce it: Ask your friend to agree to replace them if they are damaged.\n- Risk: It could hurt your friendship if something goes wrong. Reduce it: Say clearly what you expect before handing them over.\n\nNext step: Lend them only if you are comfortable with the worst case, and write down the agreement first.',
      },
    ],
  },
  {
    id: 'sample-group-project',
    title: 'How much time should I leave for a group project?',
    mode: 'question',
    minutesAgo: 7198,
    messages: [
      {
        role: 'user',
        minutesAgo: 7198,
        text: 'How much time should I leave for a group project?',
      },
      {
        role: 'assistant',
        minutesAgo: 7196,
        text: 'For a typical middle-school group project, leave about 1–2 weeks, including 2–3 extra days before the deadline.\n\n- Small poster or slides: 3–5 days.\n- Research or a presentation: 1–2 weeks.\n- Model, video, or experiment: 2–3 weeks.\n\nNext step: Agree on a group deadline that is two days before the real one, so you have time to fix problems.',
      },
      {
        role: 'user',
        minutesAgo: 7192,
        text: 'What should we do if someone misses the group deadline?',
      },
      {
        role: 'assistant',
        minutesAgo: 7190,
        text: 'Treat the missed deadline as a planning problem, not a personal attack.\n\n- Ask what got in the way and whether the task needs to be smaller.\n- Move one clear task to another person and set a new check-in date.\n- Tell your teacher early if the group is behind.\n\nNext step: Set a 10-minute check-in at the start of each work session so small problems do not become big ones.',
      },
    ],
  },
];

function newId(prefix = 'id') {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function validMode(value) {
  return MODE_KEYS.has(value) ? value : 'pros-cons';
}

function isoOrNow(value) {
  const time = Date.parse(value);
  return Number.isFinite(time) ? new Date(time).toISOString() : new Date().toISOString();
}

function titleFrom(text) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return 'New conversation';
  return clean.length > 90 ? `${clean.slice(0, 87)}…` : clean;
}

function stripOldFrogSignoff(text) {
  return text.replace(/\s*\n\s*Ribbit\.\s*🐸\s*$/i, '').trim();
}

function normalizeMessage(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const role = raw.role === 'assistant' ? 'assistant' : 'user';
  const rawText = String(raw.text || '').trim();
  const text = role === 'assistant' ? stripOldFrogSignoff(rawText) : rawText;
  if (!text) return null;
  return {
    id: String(raw.id || newId('msg')),
    role,
    text,
    mode: validMode(raw.mode),
    createdAt: isoOrNow(raw.createdAt),
  };
}

function normalizeConversation(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const messages = Array.isArray(raw.messages)
    ? raw.messages.map(normalizeMessage).filter(Boolean)
    : [];
  if (!messages.length) return null;

  const firstUser = messages.find((message) => message.role === 'user');
  return {
    id: String(raw.id || newId('chat')),
    title: titleFrom(raw.title || (firstUser ? firstUser.text : 'New conversation')),
    mode: validMode(raw.mode || messages[messages.length - 1].mode),
    createdAt: isoOrNow(raw.createdAt || messages[0].createdAt),
    updatedAt: isoOrNow(raw.updatedAt || messages[messages.length - 1].createdAt),
    messages,
  };
}

function sortConversations(conversations) {
  return [...conversations].sort(
    (a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)
  );
}

function buildSamples() {
  const now = Date.now();
  const at = (minutesAgo) => new Date(now - minutesAgo * 60_000).toISOString();

  return SAMPLE_CONVERSATIONS.map((sample) => {
    const messages = sample.messages.map((message, index) => ({
      id: `${sample.id}-m${index + 1}`,
      role: message.role,
      text: message.text,
      mode: sample.mode,
      createdAt: at(message.minutesAgo),
    }));

    return {
      id: sample.id,
      title: sample.title,
      mode: sample.mode,
      createdAt: at(sample.minutesAgo),
      updatedAt: at(sample.messages[sample.messages.length - 1].minutesAgo),
      messages,
    };
  });
}

function readStored() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    return parsed.map(normalizeConversation).filter(Boolean);
  } catch {
    return null;
  }
}

function writeStored(conversations) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(conversations));
    return true;
  } catch {
    return false;
  }
}

function migrateLegacyIdeas() {
  let ideas;
  try {
    ideas = JSON.parse(localStorage.getItem(LEGACY_KEY) || '[]');
  } catch {
    return null;
  }
  if (!Array.isArray(ideas)) return null;

  const usable = ideas.filter(
    (idea) => idea && typeof idea === 'object' && String(idea.title || '').trim()
  );
  // The old sample ideas had no answers. Replace those with the new sample chats.
  const meaningful = usable.filter(
    (idea) => !String(idea.id || '').startsWith('sample-') || String(idea.answer || '').trim()
  );
  if (!meaningful.length) return null;

  const conversations = meaningful.map((idea) => {
    const mode = validMode(idea.mode);
    const at = isoOrNow(idea.updatedAt);
    const title = titleFrom(idea.title);
    const messages = [
      {
        id: newId('msg'),
        role: 'user',
        text: String(idea.title).trim(),
        mode,
        createdAt: at,
      },
    ];
    const answer = String(idea.answer || '').trim();
    if (answer) {
      messages.push({
        id: newId('msg'),
        role: 'assistant',
        text: answer,
        mode,
        createdAt: at,
      });
    }

    return {
      id: `legacy-${idea.id || newId('chat')}`,
      title,
      mode,
      createdAt: at,
      updatedAt: at,
      messages,
    };
  });

  writeStored(conversations);
  return conversations;
}

export function listConversations() {
  const stored = readStored();
  if (stored) return sortConversations(stored);

  const migrated = migrateLegacyIdeas();
  if (migrated) return sortConversations(migrated);

  const samples = buildSamples();
  writeStored(samples);
  return sortConversations(samples);
}

export function addMessage({ conversationId, role, text, mode = 'pros-cons', createdAt } = {}) {
  const clean = String(text || '').trim();
  if (!clean) return null;

  const conversations = listConversations();
  const at = isoOrNow(createdAt);
  const safeMode = validMode(mode);
  const message = {
    id: newId('msg'),
    role: role === 'assistant' ? 'assistant' : 'user',
    text: clean,
    mode: safeMode,
    createdAt: at,
  };

  let conversation = conversationId
    ? conversations.find((item) => item.id === conversationId)
    : null;

  if (!conversation) {
    conversation = {
      id: conversationId || newId('chat'),
      title: message.role === 'user' ? titleFrom(clean) : 'New conversation',
      mode: safeMode,
      createdAt: at,
      updatedAt: at,
      messages: [],
    };
    conversations.push(conversation);
  }

  conversation.messages.push(message);
  conversation.updatedAt = at;
  conversation.mode = safeMode;

  if (message.role === 'user') {
    const firstUser = conversation.messages.find((item) => item.role === 'user');
    if (firstUser) conversation.title = titleFrom(firstUser.text);
  }

  writeStored(sortConversations(conversations));
  return conversation;
}

export function deleteConversation(id) {
  const conversations = listConversations().filter((conversation) => conversation.id !== id);
  writeStored(conversations);
  return conversations;
}

export function loadSoundSettings() {
  try {
    const parsed = JSON.parse(localStorage.getItem(SOUND_KEY) || '{}');
    const volume = Number(parsed.volume);
    return {
      enabled: parsed.enabled !== false,
      volume: Number.isFinite(volume) ? Math.min(1, Math.max(0.25, volume)) : 1,
    };
  } catch {
    return { enabled: true, volume: 1 };
  }
}

export function saveSoundSettings({ enabled = true, volume = 1 } = {}) {
  try {
    const safeVolume = Math.min(1, Math.max(0.25, Number(volume) || 1));
    localStorage.setItem(
      SOUND_KEY,
      JSON.stringify({ enabled: Boolean(enabled), volume: safeVolume })
    );
    return true;
  } catch {
    return false;
  }
}
