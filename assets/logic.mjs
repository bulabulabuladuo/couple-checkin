// Core rules for 情侣打卡 v0.1 (local prototype build).
// This module is deliberately free of DOM code so it can be unit tested with Node.
// All day boundaries are Beijing time (UTC+8, no daylight saving).

export const ROLES = Object.freeze(['boy', 'girl']);
export const ROLE_LABELS = Object.freeze({ boy: '男友', girl: '女友' });
export const ROLE_ICONS = Object.freeze({ boy: '🐻', girl: '🐰' });
export const PARTNER = Object.freeze({ boy: 'girl', girl: 'boy' });

export const SATIETY_START = 100;
export const SATIETY_MAX = 100;
export const DAILY_DRAIN = 30;
export const FIRST_CHECKIN_SATIETY = 20;
export const SECOND_CHECKIN_SATIETY = 30;
export const BOTH_CHECKIN_SATIETY = 50;
export const COINS_BOTH = 10;
export const COIN_BONUS_EVERY = 7;
export const COIN_BONUS = 5;
export const MAX_NOTE_LENGTH = 200;
export const MAX_NICKNAME_LENGTH = 12;

export const MOODS = Object.freeze([
  { id: 'happy', label: '开心', emoji: '😊' },
  { id: 'sweet', label: '甜甜', emoji: '🥰' },
  { id: 'calm', label: '平静', emoji: '😌' },
  { id: 'miss', label: '想你', emoji: '🥺' },
  { id: 'tired', label: '累了', emoji: '😪' },
  { id: 'sad', label: '难过', emoji: '😢' },
]);

export const WEATHERS = Object.freeze([
  { id: 'sunny', label: '晴', emoji: '☀️' },
  { id: 'cloudy', label: '多云', emoji: '⛅' },
  { id: 'overcast', label: '阴', emoji: '☁️' },
  { id: 'rainy', label: '雨', emoji: '🌧️' },
  { id: 'snowy', label: '雪', emoji: '❄️' },
  { id: 'windy', label: '风', emoji: '🍃' },
]);

const MOOD_IDS = new Set(MOODS.map((m) => m.id));
const WEATHER_IDS = new Set(WEATHERS.map((w) => w.id));

// Daily prompts are display-only. There is no completion state for them.
export const TASK_POOL = Object.freeze([
  '夸夸对方今天做的一件小事',
  '说一句今天最想对 Ta 说的话',
  '给对方起一个只属于今天的可爱外号',
  '问问 Ta 今天最想吃的一样东西',
  '说说今天看到的一片云或一处风景',
  '对 Ta 说一句“今天也辛苦啦”',
  '回忆一次你们都觉得好笑的瞬间',
  '今天多叫对方一声昵称',
  '给对方推荐一首正在听的歌',
  '告诉 Ta 你今天最期待的一件事',
  '问 Ta 今天有没有好好吃饭',
  '给明天的彼此留一句悄悄话',
  '用三个词形容今天的 Ta',
  '和 Ta 约一个下次见面的小计划',
  '说一件今天让你想起 Ta 的小事',
  '给 Ta 发一个可爱的表情包',
  '问 Ta 今天最开心的一瞬间',
  '对 Ta 说一句随口的土味情话',
  '和 Ta 分享你今天学到的一个小知识',
  '告诉 Ta 你此刻的心情颜色',
  '问 Ta 最近有没有想一起做的事',
  '对 Ta 说一句只有你们懂的暗号',
  '夸夸 Ta 最近的一个小变化',
  '把今天的小确幸讲给 Ta 听',
  '问 Ta 明天想被怎样叫醒（只说说）',
  '给 Ta 讲一个今天的冷笑话',
]);

const DAY_MS = 24 * 60 * 60 * 1000;
const BJ_OFFSET_MS = 8 * 60 * 60 * 1000;

function pad2(n) {
  return String(n).padStart(2, '0');
}

export function beijingDateString(ts = Date.now()) {
  const d = new Date(ts + BJ_OFFSET_MS);
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}

export function beijingTimeString(ts = Date.now()) {
  const d = new Date(ts + BJ_OFFSET_MS);
  return `${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}`;
}

export function beijingDateTimeString(ts = Date.now()) {
  const d = new Date(ts + BJ_OFFSET_MS);
  return `${d.getUTCMonth() + 1}月${d.getUTCDate()}日 ${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}`;
}

export function parseDay(day) {
  const [y, m, d] = String(day).split('-').map(Number);
  return { y, m, d };
}

export function dayToEpochDay(day) {
  const { y, m, d } = parseDay(day);
  return Math.floor(Date.UTC(y, m - 1, d) / DAY_MS);
}

export function epochDayToDay(n) {
  const d = new Date(n * DAY_MS);
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}

export function addDays(day, n) {
  return epochDayToDay(dayToEpochDay(day) + n);
}

export function daysBetween(fromDay, toDay) {
  return dayToEpochDay(toDay) - dayToEpochDay(fromDay);
}

// 0 = Sunday, 1 = Monday, ... 6 = Saturday
export function weekdayOfDay(day) {
  const { y, m, d } = parseDay(day);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function monthOfDay(day) {
  const { y, m } = parseDay(day);
  return { year: y, month: m - 1 };
}

export function formatMonthDay(day) {
  const { m, d } = parseDay(day);
  return `${m}月${d}日`;
}

export function formatFullDay(day) {
  const { y, m, d } = parseDay(day);
  return `${y}年${m}月${d}日`;
}

const WEEKDAY_LABELS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

export function weekdayLabel(day) {
  return WEEKDAY_LABELS[weekdayOfDay(day)];
}

export function createRecord(role) {
  const record = {
    note: '',
    mood: '',
    weather: '',
    updatedAt: null,
  };
  if (role === 'girl') {
    record.period = false;
    record.periodUpdatedAt = null;
  }
  return record;
}

export function createDay(day) {
  return {
    date: day,
    checkins: { boy: null, girl: null },
    records: {
      boy: createRecord('boy'),
      girl: createRecord('girl'),
    },
    completion: null,
  };
}

export function createState(now = Date.now()) {
  const today = beijingDateString(now);
  return {
    version: 1,
    createdAt: now,
    startDay: today,
    lastSettledDay: today,
    profiles: {
      boy: { nickname: '', joinedAt: null },
      girl: { nickname: '', joinedAt: null },
    },
    cat: {
      satiety: SATIETY_START,
      coins: 0,
      totalXp: 0,
    },
    days: {
      [today]: createDay(today),
    },
  };
}

/**
 * Creates every missing day up to "today" and drains 30 satiety for each
 * Beijing midnight that passed since the last settlement. Starting day is
 * never drained (the cat starts at 100 on the first day of use).
 */
export function settleTo(state, now = Date.now()) {
  const today = beijingDateString(now);
  let drainedDays = 0;
  let createdDays = 0;
  let changed = false;

  if (today > state.lastSettledDay) {
    let cursor = state.lastSettledDay;
    while (cursor < today) {
      cursor = addDays(cursor, 1);
      if (!state.days[cursor]) {
        state.days[cursor] = createDay(cursor);
        createdDays += 1;
        changed = true;
      }
      const before = state.cat.satiety;
      state.cat.satiety = Math.max(0, before - DAILY_DRAIN);
      if (state.cat.satiety !== before) changed = true;
      drainedDays += 1;
      state.lastSettledDay = cursor;
      changed = true;
    }
  }

  if (!state.days[today]) {
    state.days[today] = createDay(today);
    changed = true;
  }

  return { today, drainedDays, createdDays, changed };
}

export function xpForStreakDay(streakDay) {
  if (!Number.isInteger(streakDay) || streakDay < 1) return 0;
  return Math.floor((streakDay - 1) / 7) + 1;
}

export function coinsForStreakDay(streakDay) {
  if (!Number.isInteger(streakDay) || streakDay < 1) {
    return { baseCoins: 0, bonusCoins: 0, totalCoins: 0 };
  }
  const baseCoins = COINS_BOTH;
  const bonusCoins = streakDay % COIN_BONUS_EVERY === 0 ? COIN_BONUS : 0;
  return { baseCoins, bonusCoins, totalCoins: baseCoins + bonusCoins };
}

// Cumulative total XP needed to reach a given level.
// 0->1 needs 1; 1->2 needs 11 total; then 31, 61, 101, 151, ...
// Every new level's required-per-level XP grows by +10.
export function levelThreshold(level) {
  if (level <= 0) return 0;
  if (level === 1) return 1;
  return 1 + 5 * level * (level - 1);
}

export function levelForXp(totalXp) {
  let level = 0;
  while (levelThreshold(level + 1) <= totalXp) level += 1;
  return level;
}

export function levelProgress(totalXp) {
  const level = levelForXp(totalXp);
  const current = levelThreshold(level);
  const next = levelThreshold(level + 1);
  const span = next - current;
  const inLevel = totalXp - current;
  return {
    level,
    current,
    next,
    inLevel,
    span,
    remaining: Math.max(0, next - totalXp),
    percent: span > 0 ? Math.max(0, Math.min(100, (inLevel / span) * 100)) : 0,
  };
}

/**
 * Consecutive completed days ending exactly at `day`.
 * A day counts only when both people checked in; XP is never deducted.
 */
export function getStreakEnding(state, day) {
  let streak = 0;
  let cursor = day;
  while (cursor >= state.startDay && state.days[cursor]?.completion) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

/**
 * The streak currently on the line. If today is not completed yet, a run
 * that ended yesterday is still shown until today's midnight passes.
 */
export function currentStreak(state, today) {
  if (state.days[today]?.completion) return getStreakEnding(state, today);
  const yesterday = addDays(today, -1);
  if (yesterday >= state.startDay && state.days[yesterday]?.completion) {
    return getStreakEnding(state, yesterday);
  }
  return 0;
}

export function longestStreak(state, today) {
  let longest = 0;
  let run = 0;
  let cursor = state.startDay;
  while (cursor <= today) {
    if (state.days[cursor]?.completion) {
      run += 1;
      if (run > longest) longest = run;
    } else {
      run = 0;
    }
    cursor = addDays(cursor, 1);
  }
  return longest;
}

/**
 * Mood is derived rather than stored, so it stays correct after days are
 * settled lazily when the app is reopened.
 * - celebrate: both signed today
 * - unhappy:   yesterday was missed (until today is completed)
 * - happy:     first day, or yesterday was completed
 */
export function catMood(state, today) {
  if (state.days[today]?.completion) return 'celebrate';
  const yesterday = addDays(today, -1);
  if (yesterday >= state.startDay && !state.days[yesterday]?.completion) return 'unhappy';
  return 'happy';
}

/**
 * The one check-in mutation. Each role may sign at most once per Beijing day.
 * First signature of the day: +20 satiety. Second signature: +30 satiety so
 * the day's combined gain is +50 (both capped at 100). Completion rewards
 * (coins + XP) land immediately when the second person signs.
 */
export function checkIn(state, role, now = Date.now()) {
  if (!ROLES.includes(role)) return { ok: false, reason: 'invalid_role' };

  const settled = settleTo(state, now);
  const today = settled.today;
  const day = state.days[today];

  if (day.checkins[role]) {
    return { ok: false, reason: 'already_checked_in', today };
  }

  const isFirstOfDay = !day.checkins.boy && !day.checkins.girl;
  const satietyOffer = isFirstOfDay ? FIRST_CHECKIN_SATIETY : SECOND_CHECKIN_SATIETY;
  const satietyBefore = state.cat.satiety;
  state.cat.satiety = Math.min(SATIETY_MAX, satietyBefore + satietyOffer);
  const satietyActual = state.cat.satiety - satietyBefore;
  const checkin = { at: now, satietyOffer, satietyActual };
  day.checkins[role] = checkin;

  let completion = null;
  const bothSigned = Boolean(day.checkins.boy && day.checkins.girl);
  if (bothSigned && !day.completion) {
    const streakDay = getStreakEnding(state, addDays(today, -1)) + 1;
    const xpGain = xpForStreakDay(streakDay);
    const { baseCoins, bonusCoins, totalCoins } = coinsForStreakDay(streakDay);
    const levelBefore = levelForXp(state.cat.totalXp);
    state.cat.totalXp += xpGain;
    state.cat.coins += totalCoins;
    const info = {
      at: now,
      streakDay,
      xpGain,
      baseCoins,
      bonusCoins,
      coinsGain: totalCoins,
      levelBefore,
      levelAfter: levelForXp(state.cat.totalXp),
    };
    day.completion = info;
    completion = info;
  }

  return {
    ok: true,
    role,
    today,
    satietyOffer,
    satietyActual,
    checkin,
    completion,
    bothSigned,
  };
}

export function defaultRecord(role) {
  return createRecord(role);
}

/**
 * Edit today's record only. Past days (and any other day) are locked.
 * Notes/moods/weathers are per-person. period is girl-only, even when the
 * caller is the boy.
 */
export function saveRecord(state, { role, day, patch, now = Date.now() }) {
  if (!ROLES.includes(role)) return { ok: false, reason: 'invalid_role' };
  if (!patch || typeof patch !== 'object') return { ok: false, reason: 'invalid_patch' };

  const today = beijingDateString(now);
  if (!day || typeof day !== 'string') return { ok: false, reason: 'invalid_day' };
  if (day > today) return { ok: false, reason: 'future_day' };
  if (day !== today) return { ok: false, reason: 'history_locked' };
  if (today < state.startDay) return { ok: false, reason: 'before_start' };

  settleTo(state, now);
  const dayEntry = state.days[today];
  if (!dayEntry) return { ok: false, reason: 'no_day' };
  const record = dayEntry.records[role];
  if (!record) return { ok: false, reason: 'no_record' };

  // Validate the whole patch before mutating anything.
  if ('note' in patch && typeof patch.note !== 'string') return { ok: false, reason: 'invalid_note' };
  if ('mood' in patch && patch.mood !== '' && !MOOD_IDS.has(patch.mood)) {
    return { ok: false, reason: 'invalid_mood' };
  }
  if ('weather' in patch && patch.weather !== '' && !WEATHER_IDS.has(patch.weather)) {
    return { ok: false, reason: 'invalid_weather' };
  }
  if ('period' in patch) {
    if (role !== 'girl') return { ok: false, reason: 'period_girl_only' };
    if (typeof patch.period !== 'boolean') return { ok: false, reason: 'invalid_period' };
  }

  const touched = ['note', 'mood', 'weather', 'period'].some((key) => key in patch);
  if ('note' in patch) record.note = patch.note.slice(0, MAX_NOTE_LENGTH);
  if ('mood' in patch) record.mood = patch.mood;
  if ('weather' in patch) record.weather = patch.weather;
  if ('period' in patch) {
    record.period = patch.period;
    record.periodUpdatedAt = now;
  }
  if (touched) record.updatedAt = now;

  return { ok: true, role, day: today, record, today };
}

export function setNickname(state, role, nickname, now = Date.now()) {
  if (!ROLES.includes(role)) return { ok: false, reason: 'invalid_role' };
  if (typeof nickname !== 'string') return { ok: false, reason: 'invalid_nickname' };
  const chars = Array.from(nickname.trim()).slice(0, MAX_NICKNAME_LENGTH);
  if (chars.length === 0) return { ok: false, reason: 'empty_nickname' };
  const profile = state.profiles[role];
  if (!profile.joinedAt) profile.joinedAt = now;
  profile.nickname = chars.join('');
  return { ok: true, role, nickname: profile.nickname };
}

export function displayName(state, role) {
  return state?.profiles?.[role]?.nickname || ROLE_LABELS[role] || 'Ta';
}

export function hasRecordContent(record) {
  if (!record) return false;
  return Boolean(
    (record.note && record.note.trim()) ||
      record.mood ||
      record.weather ||
      record.period,
  );
}

export function moodInfo(id) {
  return MOODS.find((m) => m.id === id) || null;
}

export function weatherInfo(id) {
  return WEATHERS.find((w) => w.id === id) || null;
}

function fnv1a(text) {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Deterministic per-day prompt pair. Both roles always receive different
 * prompts, and every device computes the same pair for the same date.
 */
export function dailyTasks(day) {
  const rng = mulberry32(fnv1a(`tasks:${day}`));
  const count = TASK_POOL.length;
  const a = Math.floor(rng() * count);
  let b = Math.floor(rng() * (count - 1));
  if (b >= a) b += 1;
  return { boy: TASK_POOL[a], girl: TASK_POOL[b] };
}
