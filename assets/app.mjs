import {
  ROLES,
  ROLE_LABELS,
  ROLE_ICONS,
  PARTNER,
  SATIETY_MAX,
  DAILY_DRAIN,
  FIRST_CHECKIN_SATIETY,
  SECOND_CHECKIN_SATIETY,
  BOTH_CHECKIN_SATIETY,
  COIN_BONUS_EVERY,
  MAX_NOTE_LENGTH,
  MAX_NICKNAME_LENGTH,
  MOODS,
  WEATHERS,
  addDays,
  beijingDateString,
  beijingTimeString,
  weekdayLabel,
  weekdayOfDay,
  formatMonthDay,
  formatFullDay,
  monthOfDay,
  parseDay,
  daysBetween,
  createDay,
  displayName,
  levelProgress,
  currentStreak,
  longestStreak,
  catMood,
  dailyTasks,
  moodInfo,
  weatherInfo,
  hasRecordContent,
} from './logic.mjs';
import { APP_VERSION, DEVICE_KEY, SYNC_INTERVAL_MS } from './constants.mjs';
import {
  API_BASE_URL,
  API_CONFIGURED,
  ApiError,
  apiLogin,
  apiLogout,
  apiGetState,
  apiUpdateProfile,
  apiCheckIn,
  apiUpdateRecord,
} from './api.mjs';
import { catSvg, CAT_MOOD_TEXT } from './cat.mjs';

const app = document.getElementById('app');
const toastEl = document.getElementById('toast');

const ICONS = {
  paw: '<circle cx="7" cy="9" r="2.1" fill="currentColor" stroke="none"/><circle cx="12" cy="6" r="2.2" fill="currentColor" stroke="none"/><circle cx="17" cy="9" r="2.1" fill="currentColor" stroke="none"/><path d="M12 12c-3.2 0-5.5 2.2-5.5 4.7 0 1.7 1.4 2.8 3 2.5 1-.2 1.7-.5 2.5-.5s1.5.3 2.5.5c1.6.3 3-.8 3-2.5 0-2.5-2.3-4.7-5.5-4.7Z" fill="currentColor" stroke="none"/>',
  heart: '<path d="M12 20.5s-7.2-4.3-7.2-9.2A4.1 4.1 0 0 1 12 8.7a4.1 4.1 0 0 1 7.2 2.6c0 4.9-7.2 9.2-7.2 9.2Z"/>',
  home: '<path d="M3.5 10.8 12 3.8l8.5 7"/><path d="M5.5 9.6V20h13V9.6"/><path d="M9.6 20v-5.8h4.8V20"/><path d="M12 12.8c-.9-1.3-2.7-.5-2.7 1 0 1.4 2.7 2.8 2.7 2.8s2.7-1.4 2.7-2.8c0-1.5-1.8-2.3-2.7-1Z" fill="currentColor" stroke="none"/>',
  memories: '<rect x="3.2" y="5" width="17.6" height="15.8" rx="4"/><path d="M8 3v3.6M16 3v3.6M3.2 9.4h17.6"/><path d="M12 18.2s-3.1-1.8-3.1-3.9a1.8 1.8 0 0 1 3.1-1.2 1.8 1.8 0 0 1 3.1 1.2c0 2.1-3.1 3.9-3.1 3.9Z" fill="currentColor" stroke="none"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4.6 21a7.4 7.4 0 0 1 14.8 0"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="3"/><path d="M8.2 10.5V8a3.8 3.8 0 0 1 7.6 0v2.5"/><circle cx="12" cy="15.5" r="1.3" fill="currentColor" stroke="none"/>',
  calendar: '<rect x="3.2" y="5" width="17.6" height="15.8" rx="4"/><path d="M8 3v3.6M16 3v3.6M3.2 9.4h17.6"/>',
  refresh: '<path d="M20 11a8 8 0 0 0-14.3-4.6L4 8"/><path d="M4 4v4h4"/><path d="M4 13a8 8 0 0 0 14.3 4.6L20 16"/><path d="M20 20v-4h-4"/>',
};

function icon(name, cls = 'icon') {
  return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`;
}

const ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ESC_MAP[ch]);
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

let state = null;
let device = loadDevice();
let lastRenderedDay = null;
let noteSaveTimer = null;
let noteDirty = false;
let noteSaving = false;
let noteSavePromise = null;
let polling = false;
let deferredInstallPrompt = null;
let toastTimer = null;

const todayAtLoad = beijingDateString(Date.now());
const monthAtLoad = monthOfDay(todayAtLoad);
const ui = {
  tab: 'home',
  memoriesView: 'calendar',
  calendarMonth: { year: monthAtLoad.year, month: monthAtLoad.month },
  selectedDay: todayAtLoad,
  timelineFilter: 'all',
  modal: null,
  onboardingRole: null,
  unlockError: false,
  gateError: '',
  busy: false,
  authenticating: false,
  focusId: null,
  scrollTarget: null,
};

// ---------- local device identity (role + login token only) ----------

function loadDevice() {
  try {
    const raw = JSON.parse(localStorage.getItem(DEVICE_KEY) || 'null');
    if (raw && typeof raw === 'object') {
      return {
        role: ROLES.includes(raw.role) ? raw.role : null,
        token: typeof raw.token === 'string' && raw.token ? raw.token : null,
      };
    }
  } catch {
    // fall through
  }
  return { role: null, token: null };
}

function saveDevice() {
  try {
    localStorage.setItem(
      DEVICE_KEY,
      JSON.stringify({
        role: ROLES.includes(device.role) ? device.role : null,
        token: device.token || null,
      }),
    );
  } catch {
    // Private mode / storage disabled: the app still works for this tab.
  }
}

/**
 * The API only returns days that have check-in/record data. The UI also wants
 * empty day cells between startDay and today, so fill those in memory only.
 */
function normalizeState(raw) {
  if (!raw || typeof raw !== 'object' || !raw.days || !raw.cat || !raw.profiles) {
    throw new Error('后端返回的数据格式不正确。');
  }
  const days = {};
  for (const [day, entry] of Object.entries(raw.days)) {
    if (entry && typeof entry === 'object') days[day] = entry;
  }
  const today = beijingDateString(Date.now());
  if (typeof raw.startDay === 'string' && raw.startDay <= today) {
    let cursor = raw.startDay;
    while (cursor <= today) {
      if (!days[cursor]) days[cursor] = createDay(cursor);
      cursor = addDays(cursor, 1);
    }
  }
  return { ...raw, days };
}

// ---------- toast / misc ----------

function showToast(text, emoji = '') {
  if (!toastEl) return;
  toastEl.innerHTML = `${emoji ? `<span class="toast-emoji" aria-hidden="true">${emoji}</span>` : ''}<span>${esc(text)}</span>`;
  toastEl.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('is-visible'), 2600);
}

function avatarHtml(role, size = '') {
  return `<span class="avatar avatar-${role} ${size}" aria-hidden="true">${ROLE_ICONS[role] || '🐾'}</span>`;
}

function setSavedState(text, saving = false) {
  const saved = document.getElementById('record-saved');
  if (saved) {
    saved.textContent = text;
    saved.classList.toggle('is-saving', saving);
  }
}

function scheduleNoteSave(delay = 450) {
  if (noteSaveTimer) clearTimeout(noteSaveTimer);
  noteSaveTimer = setTimeout(() => {
    noteSaveTimer = null;
    flushNoteSave();
  }, delay);
}

async function flushNoteSave({ keepalive = false, silent = false } = {}) {
  if (noteSaveTimer) {
    clearTimeout(noteSaveTimer);
    noteSaveTimer = null;
  }
  if (noteSavePromise) {
    try {
      await noteSavePromise;
    } catch {
      // handled inside the original save
    }
  }
  if (!noteDirty || noteSaving || !state || !device.token) return;

  noteSavePromise = (async () => {
    noteSaving = true;
    try {
      while (noteDirty && state && device.token) {
        const today = beijingDateString(Date.now());
        const record = state.days?.[today]?.records?.[device.role];
        if (!record) break;
        const textarea = document.getElementById('note-input');
        const value = textarea ? textarea.value : record.note;
        noteDirty = false;
        setSavedState('保存中…', true);
        try {
          await apiUpdateRecord(device.token, { note: value }, { keepalive });
          if (noteDirty) continue;
          setSavedState('已保存 ✓', false);
        } catch (error) {
          noteDirty = true;
          setSavedState('保存失败，稍后重试', false);
          if (!silent) handleApiError(error);
          break;
        }
      }
    } finally {
      noteSaving = false;
      noteSavePromise = null;
    }
  })();
  await noteSavePromise;
}

function countCompletedDays(today) {
  let count = 0;
  let cursor = state.startDay;
  while (cursor <= today) {
    if (state.days[cursor]?.completion) count += 1;
    cursor = addDays(cursor, 1);
  }
  return count;
}

// ---------- render: entry ----------

function render() {
  const today = beijingDateString(Date.now());
  lastRenderedDay = today;

  if (!device.token || !state) {
    app.innerHTML = renderGate();
    postRender();
    return;
  }

  if (!ROLES.includes(device.role)) device.role = null;
  if (!device.role || !state.profiles?.[device.role]?.nickname) {
    if (device.role) ui.onboardingRole = device.role;
    app.innerHTML = renderOnboarding();
    postRender();
    return;
  }

  let page;
  if (ui.tab === 'memories') page = renderMemories(today);
  else if (ui.tab === 'me') page = renderMe(today);
  else page = renderHome(today);

  app.innerHTML = `${renderTopbar()}${page}${renderNav()}${renderModal()}`;
  postRender();
}

function postRender() {
  document.body.classList.toggle('modal-open', Boolean(ui.modal));
  if (ui.focusId) {
    const el = document.getElementById(ui.focusId);
    ui.focusId = null;
    if (el) {
      el.focus({ preventScroll: true });
      if (typeof el.select === 'function') {
        try {
          el.select();
        } catch {
          // password fields do not always support selecting
        }
      }
    }
  }
  if (ui.scrollTarget) {
    const id = ui.scrollTarget;
    ui.scrollTarget = null;
    requestAnimationFrame(() => {
      const el = document.getElementById(id);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }
}

// ---------- render: gate / onboarding ----------

function renderGate() {
  return `<main class="gate-page">
    <div class="gate-bg" aria-hidden="true">
      <span class="bg-heart bg-h1">💗</span><span class="bg-heart bg-h2">💜</span>
      <span class="bg-heart bg-h3">✨</span><span class="bg-heart bg-h4">🐾</span>
      <span class="bg-heart bg-h5">⭐</span><span class="bg-heart bg-h6">💗</span>
    </div>
    <div class="gate-brand">
      <img class="gate-icon" src="./icons/icon-192.png" alt="" width="96" height="96">
      <h1 class="gate-title">小猫打卡</h1>
      <p class="gate-tagline">只属于我们两个人的异地恋小屋</p>
    </div>
    <form id="unlock-form" class="gate-card ${ui.unlockError ? 'has-error' : ''}" autocomplete="off" novalidate>
      <div class="gate-lock" aria-hidden="true">${icon('lock', 'icon-lock')}</div>
      <h2 class="gate-card-title">输入我们的共享口令</h2>
      <p class="gate-card-sub">口令只由后端校验，不会保存在前端。</p>
      <label class="sr-only" for="unlock-input">共享口令</label>
      <div class="passcode-row">
        <input id="unlock-input" name="passcode" class="text-input passcode-input" type="password" inputmode="text" autocomplete="off" placeholder="共享口令" required>
        <button type="submit" class="btn btn-primary">进入小屋</button>
      </div>
      ${!API_CONFIGURED ? '<p class="form-error" role="alert">还没有配置后端地址：请修改 config.js 里的 API_BASE_URL。</p>' : ''}
      ${ui.gateError ? `<p class="form-error" role="alert">${esc(ui.gateError)}</p>` : ''}
    </form>
    <p class="gate-foot">异地联机 · 数据同步到 Cloudflare Workers KV<br>口令只在服务端校验</p>
  </main>`;
}

function renderOnboarding() {
  const role = ui.onboardingRole;
  const roleStep = !role;
  const roleLocked = Boolean(device.role);
  const boyName = state?.profiles?.boy?.nickname || '';
  const girlName = state?.profiles?.girl?.nickname || '';
  return `<main class="gate-page onboarding-page">
    <div class="gate-bg" aria-hidden="true">
      <span class="bg-heart bg-h1">💗</span><span class="bg-heart bg-h2">✨</span>
      <span class="bg-heart bg-h3">💜</span><span class="bg-heart bg-h4">🐾</span>
      <span class="bg-heart bg-h5">⭐</span>
    </div>
    <div class="gate-brand">
      <img class="gate-icon" src="./icons/icon-192.png" alt="" width="86" height="86">
      <h1 class="gate-title">小猫打卡</h1>
      <p class="gate-tagline">${roleStep ? '先告诉我，你是谁？' : '欢迎来到我们的小屋'}</p>
    </div>
    ${roleStep
      ? `<section class="onboard-card" aria-label="选择角色">
          <span class="eyebrow">第一次见面</span>
          <h2 class="onboard-title">你是哪一位？</h2>
          <p class="onboard-sub">选好之后，这台设备会记住你的身份和昵称；第一版不能交换角色。</p>
          <div class="role-grid">
            <button type="button" class="role-option role-option-boy" data-action="choose-onboarding-role" data-role="boy">
              <span class="role-emoji" aria-hidden="true">🐻</span><strong>男友</strong><small>${boyName ? `已有昵称：${esc(boyName)}` : '男朋友'}</small>
            </button>
            <button type="button" class="role-option role-option-girl" data-action="choose-onboarding-role" data-role="girl">
              <span class="role-emoji" aria-hidden="true">🐰</span><strong>女友</strong><small>${girlName ? `已有昵称：${esc(girlName)}` : '女朋友'}</small>
            </button>
          </div>
          <p class="mini-note">两台设备请分别选择男友和女友；另一台设备用同一个共享口令登录。身份会记在这台设备上。</p>
        </section>`
      : `<form id="onboard-form" class="onboard-card" novalidate>
          <span class="role-pill role-pill-${role}">${ROLE_ICONS[role]} ${ROLE_LABELS[role]}</span>
          <h2 class="onboard-title">你的昵称是？</h2>
          <p class="onboard-sub">Ta 会在小屋里看到这个名字，以后也可以随时改。</p>
          <label class="sr-only" for="onboard-nickname">我的昵称</label>
          <input id="onboard-nickname" name="nickname" class="text-input big-input" type="text" maxlength="${MAX_NICKNAME_LENGTH}" placeholder="比如：小熊" required autocomplete="off">
          <button type="submit" class="btn btn-primary btn-wide">开始我们的小屋</button>
          ${roleLocked ? '' : '<button type="button" class="link-btn" data-action="onboarding-back">← 返回重选角色</button>'}
        </form>`}
    <p class="gate-foot">异地联机 · 身份会保存在这台设备上</p>
  </main>`;
}

// ---------- render: shared chrome ----------

function renderTopbar() {
  const me = device.role;
  const meName = displayName(state, me);
  return `<header class="topbar">
    <div class="topbar-inner">
      <div class="brand">
        <span class="brand-mark">${icon('paw')}</span>
        <div class="brand-text"><span class="brand-name">小猫打卡</span><span class="brand-sub">我们的异地恋小屋</span></div>
        <span class="proto-badge">异地联机</span>
      </div>
      <button type="button" class="me-chip" data-action="tab" data-tab="me" aria-label="打开我的">
        ${avatarHtml(me, 'small')}<span class="me-chip-name">${esc(meName)}</span>
      </button>
    </div>
  </header>`;
}

function renderNav() {
  const items = [
    { tab: 'home', label: '小屋', icon: 'home' },
    { tab: 'memories', label: '回忆', icon: 'memories' },
    { tab: 'me', label: '我的', icon: 'user' },
  ];
  return `<nav class="bottom-nav" aria-label="主导航">
    ${items.map((item) => `<button type="button" class="nav-item ${ui.tab === item.tab ? 'is-active' : ''}" data-action="tab" data-tab="${item.tab}" ${ui.tab === item.tab ? 'aria-current="page"' : ''}>
      ${icon(item.icon, 'nav-icon')}<span>${item.label}</span>
    </button>`).join('')}
  </nav>`;
}

// ---------- render: home ----------

function renderPersonChip(role, entry, me) {
  const signed = entry.checkins[role];
  return `<div class="person-chip ${signed ? 'is-signed' : ''}">
    ${avatarHtml(role, 'small')}
    <div class="person-chip-text">
      <span class="person-name">${esc(displayName(state, role))}${role === me ? '<span class="you-tag">我</span>' : ''}</span>
      <span class="person-state">${signed ? `已签到 ${beijingTimeString(signed.at)}` : '还没签到'}</span>
    </div>
    <span class="check-dot ${signed ? 'is-on' : ''}" aria-hidden="true">${signed ? '✓' : ''}</span>
  </div>`;
}

function renderDoneBanner(c) {
  return `<div class="done-banner" role="status">
    <span class="done-icon" aria-hidden="true">💞</span>
    <div class="done-text">
      <strong>今日完成</strong>
      <span>金币 +${c.coinsGain}${c.bonusCoins ? `（含每满 ${COIN_BONUS_EVERY} 天 +${c.bonusCoins}）` : ''} · 经验 +${c.xpGain} · 连续第 ${c.streakDay} 天</span>
    </div>
  </div>`;
}

function renderPickChip(kind, option, selected) {
  const action = kind === 'mood' ? 'set-mood' : 'set-weather';
  return `<button type="button" class="pick-chip ${selected ? 'is-active' : ''}" data-action="${action}" data-${kind}="${option.id}" aria-pressed="${selected}">
    <span class="chip-emoji" aria-hidden="true">${option.emoji}</span>${option.label}
  </button>`;
}

function renderPeriodToggle(rec) {
  const on = Boolean(rec.period);
  return `<button type="button" class="period-toggle ${on ? 'is-on' : ''}" role="switch" aria-checked="${on}" data-action="toggle-period" aria-label="大姨妈来了">
    <span class="period-icon" aria-hidden="true">🌸</span>
    <span class="period-text"><strong>大姨妈来了</strong><small>仅女生可标记 · 不影响小猫</small></span>
    <span class="switch-ui" aria-hidden="true"><span></span></span>
  </button>`;
}

function renderPartnerToday(role, rec) {
  const mood = moodInfo(rec.mood);
  const weather = weatherInfo(rec.weather);
  const chips = [];
  if (mood) chips.push(`<span class="tag">${mood.emoji} ${mood.label}</span>`);
  if (weather) chips.push(`<span class="tag">${weather.emoji} ${weather.label}</span>`);
  const isGirl = role === 'girl';
  const boyViewingGirl = isGirl && device.role === 'boy';
  if (isGirl) {
    if (rec.period) chips.push('<span class="tag tag-period">🌸 大姨妈来了</span>');
    else if (boyViewingGirl) chips.push('<span class="tag tag-muted">🌸 大姨妈未标记</span>');
  }
  const hasPersonalContent = Boolean(mood || weather || (rec.note && rec.note.trim()));
  return `<div class="partner-body">
    ${chips.length ? `<div class="tag-row">${chips.join('')}</div>` : ''}
    ${rec.note && rec.note.trim()
      ? `<p class="note-text">${esc(rec.note)}</p>`
      : `<p class="muted small">${hasPersonalContent ? '没有写悄悄话' : 'Ta 今天还没有写记录～'}</p>`}
    ${boyViewingGirl ? `<p class="mini-note">${icon('lock', 'icon-xs')} 大姨妈状态仅女生可填写，男生只读</p>` : ''}
    ${!state.profiles[role]?.joinedAt ? `<p class="mini-note">${icon('user', 'icon-xs')} Ta 还没来过小屋，把网址和口令发给 Ta，等 Ta 登录吧</p>` : ''}
  </div>`;
}

function renderHome(today) {
  const me = device.role;
  const other = PARTNER[me];
  const entry = state.days[today];
  const meRec = entry.records[me];
  const otherRec = entry.records[other];
  const meName = displayName(state, me);
  const otherName = displayName(state, other);
  const mood = catMood(state, today);
  const progress = levelProgress(state.cat.totalXp);
  const satiety = state.cat.satiety;
  const tasks = dailyTasks(today);
  const streak = state.streak?.current ?? currentStreak(state, today);
  const longest = state.streak?.longest ?? longestStreak(state, today);
  const dayNumber = daysBetween(state.startDay, today) + 1;
  const catScale = (0.87 + Math.min(progress.level, 6) * 0.022).toFixed(3);
  const meSigned = Boolean(entry.checkins[me]);
  const otherSigned = Boolean(entry.checkins[other]);
  const completion = entry.completion;

  let checkinTitle = '今天也要一起呀';
  if (completion) checkinTitle = '今天完成啦';
  else if (meSigned) checkinTitle = '等 Ta 来签到';
  else if (otherSigned) checkinTitle = '就等你啦';

  let hint = `双方都签到才算完成；先签到 +${FIRST_CHECKIN_SATIETY} 饱食度，第二个人签到再 +${SECOND_CHECKIN_SATIETY}。`;
  if (completion) hint = `今天完成啦！明天北京时间 00:00 会先扣 ${DAILY_DRAIN} 点饱食度。`;
  else if (meSigned) hint = '已经签好啦，等 Ta 也来签到，今天才算完成。';
  else if (otherSigned) hint = 'Ta 已经签到啦，就等你啦～';

  return `<div class="page page-home">
    <div class="home-layout">
      <section class="cat-card" aria-label="我们的小猫">
        <header class="cat-card-top">
          <div class="cat-heading">
            <span class="eyebrow">我们的小猫</span>
            <span class="level-pill" title="小猫的成长等级">Lv.${progress.level}</span>
          </div>
          <span class="day-pill">一起的第 ${dayNumber} 天</span>
        </header>
        <div class="cat-scene">
          <span class="scene-deco deco-star1" aria-hidden="true">✨</span>
          <span class="scene-deco deco-star2" aria-hidden="true">⭐</span>
          <span class="scene-deco deco-heart1" aria-hidden="true">💗</span>
          <span class="scene-deco deco-heart2" aria-hidden="true">💜</span>
          <span class="scene-deco deco-paw" aria-hidden="true">🐾</span>
          <p class="speech-bubble ${mood === 'unhappy' ? 'is-sad' : ''}">${esc(CAT_MOOD_TEXT[mood])}</p>
          <div class="cat-wrap mood-${mood}" style="--cat-scale:${catScale}">
            <div class="cat-burst" aria-hidden="true"><span>💗</span><span>✨</span><span>💜</span><span>⭐</span><span>💖</span><span>✨</span></div>
            ${catSvg(mood)}
          </div>
        </div>
        <div class="cat-meters">
          <div class="meter-row">
            <div class="meter-head"><span>🐟 饱食度</span><strong>${satiety}<small> / ${SATIETY_MAX}</small></strong></div>
            <div class="meter" role="progressbar" aria-label="小猫饱食度" aria-valuemin="0" aria-valuemax="${SATIETY_MAX}" aria-valuenow="${satiety}">
              <span class="meter-fill satiety-fill ${satiety < 30 ? 'is-low' : ''}" style="width:${Math.max(0, Math.min(100, (satiety / SATIETY_MAX) * 100))}%"></span>
            </div>
          </div>
          <div class="meter-row">
            <div class="meter-head"><span>🌱 成长值</span><strong>${progress.inLevel}<small> / ${progress.span} XP</small></strong></div>
            <div class="meter" role="progressbar" aria-label="成长经验" aria-valuemin="0" aria-valuemax="${progress.span}" aria-valuenow="${progress.inLevel}">
              <span class="meter-fill growth-fill" style="width:${progress.percent}%"></span>
            </div>
          </div>
          <p class="meter-hint">距离 Lv.${progress.level + 1} 还差 ${progress.remaining} 经验 · 每天 00:00 先扣 ${DAILY_DRAIN} 饱食度</p>
        </div>
      </section>

      <section class="card checkin-card" aria-label="今日打卡">
        <div class="section-head">
          <div><span class="eyebrow">今日打卡</span><h2 class="section-title">${checkinTitle}</h2></div>
          <span class="date-chip">${weekdayLabel(today)} · ${formatMonthDay(today)}</span>
        </div>
        <div class="checkin-people">
          ${renderPersonChip('boy', entry, me)}
          ${renderPersonChip('girl', entry, me)}
        </div>
        <div class="checkin-action">
          ${completion
            ? renderDoneBanner(completion)
            : meSigned
              ? '<button type="button" class="btn btn-primary btn-wide btn-checkin" disabled>今天已签到 <span aria-hidden="true">✓</span></button>'
              : `<button type="button" class="btn btn-primary btn-wide btn-checkin" data-action="checkin">${icon('heart', 'icon-sm')} 我来签到</button>`}
        </div>
        <p class="checkin-hint">${hint}</p>
      </section>

      <section class="stats-row" aria-label="数据">
        <div class="stat-card"><span class="stat-emoji" aria-hidden="true">🔥</span><span class="stat-label">当前连续</span><strong class="stat-value">${streak}<small>天</small></strong></div>
        <div class="stat-card"><span class="stat-emoji" aria-hidden="true">🏆</span><span class="stat-label">最长连续</span><strong class="stat-value">${longest}<small>天</small></strong></div>
        <div class="stat-card"><span class="stat-emoji" aria-hidden="true">🪙</span><span class="stat-label">金币</span><strong class="stat-value">${state.cat.coins}<small>枚</small></strong></div>
      </section>

      <section class="card tasks-card" aria-label="今日小任务">
        <div class="section-head">
          <div><span class="eyebrow">今日小任务</span><h2 class="section-title">给今天加一点甜</h2></div>
          <span class="soft-pill">仅展示</span>
        </div>
        <div class="task-list">
          <div class="task-item">
            ${avatarHtml('boy', 'small')}
            <div class="task-text"><span class="task-for">给 ${esc(displayName(state, 'boy'))}</span><p>${esc(tasks.boy)}</p></div>
          </div>
          <div class="task-item">
            ${avatarHtml('girl', 'small')}
            <div class="task-text"><span class="task-for">给 ${esc(displayName(state, 'girl'))}</span><p>${esc(tasks.girl)}</p></div>
          </div>
        </div>
        <p class="task-hint">每天随机两条不同文案，只给你们一个话题；不能打卡，也不影响连续、小猫、金币和经验。</p>
      </section>

      <section class="card record-card" id="today-record" aria-label="今天的记录">
        <div class="section-head">
          <div><span class="eyebrow">今天的悄悄话</span><h2 class="section-title">${esc(meName)} 的今日记录</h2></div>
          <span class="soft-pill">仅今天可改</span>
        </div>
        <div class="record-layout">
          <div class="record-editor">
            <div class="field-block">
              <span class="field-label">现在的心情</span>
              <div class="chip-row" role="group" aria-label="心情">
                ${MOODS.map((m) => renderPickChip('mood', m, meRec.mood === m.id)).join('')}
              </div>
            </div>
            <div class="field-block">
              <span class="field-label">今天的天气</span>
              <div class="chip-row" role="group" aria-label="天气">
                ${WEATHERS.map((w) => renderPickChip('weather', w, meRec.weather === w.id)).join('')}
              </div>
            </div>
            <div class="field-block">
              <label class="field-label" for="note-input">想对 Ta 说点什么</label>
              <div class="note-wrap">
                <textarea id="note-input" class="note-input" data-record-note maxlength="${MAX_NOTE_LENGTH}" rows="4" placeholder="今天的小事、想说的话，都可以写在这里…">${esc(meRec.note)}</textarea>
                <div class="note-meta"><span id="note-count">${meRec.note.length}/${MAX_NOTE_LENGTH}</span><span id="record-saved" class="saved-state">${meRec.updatedAt ? '已保存 ✓' : '自动保存'}</span></div>
              </div>
            </div>
            ${me === 'girl' ? renderPeriodToggle(meRec) : ''}
            <p class="field-note">备注、心情、天气只有当天能改，过了北京时间 24:00 就变成历史啦。${me === 'girl' ? '大姨妈标记只有女生能填，不影响小猫。' : ''}</p>
          </div>
          <aside class="partner-today" aria-label="Ta 的今天">
            <div class="partner-head">
              ${avatarHtml(other, 'small')}
              <div><span class="eyebrow">Ta 的今天</span><strong>${esc(otherName)}</strong></div>
            </div>
            ${renderPartnerToday(other, otherRec)}
          </aside>
        </div>
      </section>
    </div>
  </div>`;
}

// ---------- render: memories ----------

function dayStatus(day, today) {
  const entry = state.days[day];
  const completed = Boolean(entry?.completion);
  const anyCheckin = Boolean(entry?.checkins?.boy || entry?.checkins?.girl);
  if (completed) return { key: 'complete', label: '双方都签到 · 完成' };
  if (day === today) {
    if (anyCheckin) return { key: 'partial', label: '还差一个人签到' };
    return { key: 'pending', label: '今天还没签到' };
  }
  if (anyCheckin) return { key: 'partial', label: '只有一人签到 · 未完成' };
  return { key: 'missed', label: '没有签到 · 未完成' };
}

function renderMembersTabs(view) {
  return [['calendar', '日历', 'calendar'], ['timeline', '时间线', 'heart']]
    .map(([id, label, iconName]) => `<button type="button" role="tab" aria-selected="${view === id}" class="seg-btn ${view === id ? 'is-active' : ''}" data-action="memories-view" data-view="${id}">${icon(iconName, 'icon-xs')} ${label}</button>`)
    .join('');
}

function renderMemories(today) {
  const view = ui.memoriesView;
  return `<div class="page page-memories">
    <div class="page-head">
      <div><span class="eyebrow">我们的回忆</span><h1 class="page-title">每一天都算数</h1></div>
      <div class="segmented" role="tablist" aria-label="回忆视图">${renderMembersTabs(view)}</div>
    </div>
    ${view === 'timeline' ? renderTimeline(today) : renderCalendar(today)}
  </div>`;
}

function calendarCells(year, month, today) {
  const firstDay = `${year}-${pad2(month + 1)}-01`;
  const lead = (weekdayOfDay(firstDay) + 6) % 7;
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const cells = [];
  for (let i = 0; i < lead; i++) cells.push('<div class="cal-cell is-empty" aria-hidden="true"></div>');

  for (let d = 1; d <= daysInMonth; d++) {
    const day = `${year}-${pad2(month + 1)}-${pad2(d)}`;
    const entry = state.days[day];
    const complete = Boolean(entry?.completion);
    const any = Boolean(entry?.checkins?.boy || entry?.checkins?.girl);
    const partial = !complete && any;
    const isToday = day === today;
    const future = day > today;
    const beforeStart = day < state.startDay;
    const missed = !complete && !any && day >= state.startDay && day < today;
    const period = Boolean(entry?.records?.girl?.period);
    const selectable = !future && !beforeStart;

    const classes = ['cal-cell'];
    if (isToday) classes.push('is-today');
    if (future) classes.push('is-future');
    if (beforeStart) classes.push('is-before-start');
    if (selectable) classes.push('is-clickable');
    if (ui.selectedDay === day) classes.push('is-selected');
    if (complete) classes.push('is-complete');
    if (partial) classes.push('is-partial');
    if (period) classes.push('has-period');

    let marks = '';
    if (complete) marks += '<span class="cal-mark mark-complete" aria-hidden="true">♥</span>';
    else if (partial) marks += '<span class="cal-mark mark-partial" aria-hidden="true"></span>';
    else if (missed) marks += '<span class="cal-mark mark-missed" aria-hidden="true"></span>';
    if (period) marks += '<span class="cal-mark mark-period" aria-hidden="true">🌸</span>';

    const ariaBits = [`${month + 1}月${d}日`];
    if (complete) ariaBits.push('双方已签到');
    else if (partial) ariaBits.push('只有一人签到');
    else if (missed) ariaBits.push('未完成');
    else if (isToday) ariaBits.push('今天');
    else if (future) ariaBits.push('未来');
    else if (beforeStart) ariaBits.push('还未开始');
    if (period) ariaBits.push('大姨妈标记');

    cells.push(`<button type="button" class="${classes.join(' ')}" ${selectable ? `data-action="select-day" data-day="${day}"` : 'disabled'} aria-label="${ariaBits.join('，')}" aria-pressed="${ui.selectedDay === day}">
      <span class="cal-daynum">${d}</span>
      <span class="cal-marks" aria-hidden="true">${marks}</span>
    </button>`);
  }
  while (cells.length % 7 !== 0) cells.push('<div class="cal-cell is-empty" aria-hidden="true"></div>');
  return cells.join('');
}

function renderCalendar(today) {
  const { year, month } = ui.calendarMonth;
  const current = monthOfDay(today);
  const isCurrentMonth = year === current.year && month === current.month;
  return `<div class="calendar-layout">
    <section class="card calendar-card" aria-label="打卡日历">
      <div class="calendar-toolbar">
        <button type="button" class="icon-btn" data-action="cal-prev" aria-label="上个月">‹</button>
        <div class="calendar-title-wrap">
          <h2 class="calendar-title">${year}年${month + 1}月</h2>
          ${!isCurrentMonth ? '<button type="button" class="link-btn" data-action="cal-today">回到今天</button>' : ''}
        </div>
        <button type="button" class="icon-btn" data-action="cal-next" aria-label="下个月">›</button>
      </div>
      <div class="weekday-row" aria-hidden="true">${['一', '二', '三', '四', '五', '六', '日'].map((d) => `<span>${d}</span>`).join('')}</div>
      <div class="calendar-grid">${calendarCells(year, month, today)}</div>
      <div class="calendar-legend" aria-hidden="true">
        <span><i class="legend-mark mark-complete">♥</i> 双方签到</span>
        <span><i class="legend-mark legend-partial"></i> 只签一人</span>
        <span><i class="legend-mark legend-missed"></i> 未完成</span>
        <span><i class="legend-mark legend-period">🌸</i> 大姨妈</span>
      </div>
    </section>
    <section class="card day-detail-card" id="day-detail" aria-live="polite">${renderDayDetail(today)}</section>
  </div>`;
}

function renderDetailPerson(role, entry) {
  const rec = entry.records[role];
  const signed = entry.checkins[role];
  const chips = [];
  const mood = moodInfo(rec.mood);
  const weather = weatherInfo(rec.weather);
  if (mood) chips.push(`<span class="tag">${mood.emoji} ${mood.label}</span>`);
  if (weather) chips.push(`<span class="tag">${weather.emoji} ${weather.label}</span>`);
  if (role === 'girl') {
    if (rec.period) chips.push('<span class="tag tag-period">🌸 大姨妈来了</span>');
    else if (device.role === 'boy') chips.push('<span class="tag tag-muted">🌸 大姨妈未标记 · 只读</span>');
  }
  return `<div class="detail-person">
    <div class="detail-person-head">
      ${avatarHtml(role)}
      <div class="detail-person-name"><strong>${esc(displayName(state, role))}</strong>${role === device.role ? '<span class="you-tag">我</span>' : ''}</div>
      <span class="time-badge ${signed ? 'is-on' : ''}">${signed ? `已签到 ${beijingTimeString(signed.at)}` : '未签到'}</span>
    </div>
    ${chips.length ? `<div class="tag-row">${chips.join('')}</div>` : ''}
    ${rec.note && rec.note.trim() ? `<p class="note-text">${esc(rec.note)}</p>` : '<p class="muted small">没有写悄悄话</p>'}
  </div>`;
}

function renderDayDetail(today) {
  const day = ui.selectedDay;
  if (!day) {
    return '<div class="empty-state"><span class="empty-emoji" aria-hidden="true">🗓️</span><p>点日历里的某一天，看看你们那天的小记录。</p></div>';
  }
  const entry = state.days[day];
  if (!entry) {
    return '<div class="empty-state"><span class="empty-emoji" aria-hidden="true">🗓️</span><p>这一天还没有记录。</p></div>';
  }
  const status = dayStatus(day, today);
  const isToday = day === today;
  const completion = entry.completion;
  let summary;
  if (completion) {
    summary = `金币 +${completion.coinsGain}${completion.bonusCoins ? `（含每满 ${COIN_BONUS_EVERY} 天 +${completion.bonusCoins}）` : ''} · 经验 +${completion.xpGain} · 连续第 ${completion.streakDay} 天`;
  } else if (isToday) {
    summary = status.key === 'partial'
      ? '今天还没结束，等另一个人签到就能完成；北京时间 24:00 截止。'
      : '今天才开始，双方都签到才算完成。';
  } else {
    summary = status.key === 'partial'
      ? '只有一个人签到，这一天不算完成，没有金币和经验。'
      : '两个人都没有签到，这一天不算完成；小猫在次日会不高兴，也不加经验。';
  }
  return `<div class="detail-head">
    <div><span class="eyebrow">${isToday ? '今天' : '那一天'}</span><h2 class="section-title">${formatMonthDay(day)} · ${weekdayLabel(day)}</h2></div>
    <span class="status-pill status-${status.key}">${status.label}</span>
  </div>
  <p class="detail-summary ${completion ? 'is-complete' : ''}">${summary}</p>
  <div class="detail-people">
    ${renderDetailPerson('boy', entry)}
    ${renderDetailPerson('girl', entry)}
  </div>
  ${isToday
    ? '<button type="button" class="btn btn-soft btn-wide" data-action="go-record-today">去小屋记录今天 →</button>'
    : `<p class="lock-note">${icon('lock', 'icon-xs')} 历史记录只读，不可修改</p>`}`;
}

function renderTimelinePerson(role, entry) {
  const rec = entry.records[role];
  const signed = entry.checkins[role];
  const chips = [];
  const mood = moodInfo(rec.mood);
  const weather = weatherInfo(rec.weather);
  if (mood) chips.push(`<span class="tag">${mood.emoji} ${mood.label}</span>`);
  if (weather) chips.push(`<span class="tag">${weather.emoji} ${weather.label}</span>`);
  if (role === 'girl') {
    if (rec.period) chips.push('<span class="tag tag-period">🌸 大姨妈来了</span>');
    else if (device.role === 'boy') chips.push('<span class="tag tag-muted">🌸 大姨妈未标记 · 只读</span>');
  }
  return `<div class="tl-person">
    <div class="tl-person-head">
      ${avatarHtml(role, 'small')}
      <strong>${esc(displayName(state, role))}</strong>
      ${role === device.role ? '<span class="you-tag">我</span>' : ''}
      <span class="time-badge ${signed ? 'is-on' : ''}">${signed ? `已签到 ${beijingTimeString(signed.at)}` : '未签到'}</span>
    </div>
    ${chips.length ? `<div class="tag-row">${chips.join('')}</div>` : ''}
    ${rec.note && rec.note.trim() ? `<p class="note-text">${esc(rec.note)}</p>` : '<p class="muted small">没有写悄悄话</p>'}
  </div>`;
}

function renderTimelineDay(day, today, filter) {
  const entry = state.days[day];
  const status = dayStatus(day, today);
  const isToday = day === today;
  const me = device.role;
  const other = PARTNER[me];
  const rolesToShow = filter === 'all' ? ['boy', 'girl'] : filter === 'mine' ? [me] : [other];
  const hasAnyContent = ROLES.some((role) => entry.checkins[role] || hasRecordContent(entry.records[role]));
  const compactEmpty = filter === 'all' && !hasAnyContent && !isToday && !entry.completion;
  const completion = entry.completion;
  const { m, d } = parseDay(day);
  const body = compactEmpty
    ? '<p class="timeline-empty-note">这一天两个人都没有签到，也没有留下记录。</p>'
    : rolesToShow.map((role) => renderTimelinePerson(role, entry)).join('');
  const reward = completion
    ? `<div class="timeline-reward">🪙 金币 +${completion.coinsGain}${completion.bonusCoins ? `<span>（含每满 ${COIN_BONUS_EVERY} 天 +${completion.bonusCoins}）</span>` : ''}<i>·</i>✨ 经验 +${completion.xpGain}<i>·</i>🔥 连续第 ${completion.streakDay} 天</div>`
    : '';
  let noteText = '';
  if (!completion && isToday) {
    noteText = '<p class="timeline-missed-note is-pending">今天还没结束，双方都签到就算完成。</p>';
  } else if (!completion) {
    noteText = `<p class="timeline-missed-note">${status.key === 'partial' ? '只有一人签到，不算完成，没有金币和经验。' : '没有完成，这一天不加经验，小猫次日会不高兴。'}</p>`;
  }
  return `<article class="timeline-day status-${status.key} ${isToday ? 'is-today' : ''}">
    <div class="timeline-date" aria-hidden="true"><span>${m}月</span><strong>${d}</strong><span>${weekdayLabel(day)}</span></div>
    <div class="timeline-body">
      <div class="timeline-top">
        <div class="timeline-date-text"><span class="eyebrow">${isToday ? '今天' : formatFullDay(day)}</span><h3>${m}月${d}日 · ${weekdayLabel(day)}</h3></div>
        <span class="status-pill status-${status.key}">${status.label}</span>
      </div>
      ${reward}
      ${body}
      ${noteText}
      ${isToday
        ? '<button type="button" class="link-btn" data-action="go-record-today">去小屋记录今天 →</button>'
        : `<p class="lock-note">${icon('lock', 'icon-xs')} 历史记录只读</p>`}
    </div>
  </article>`;
}

function renderTimeline(today) {
  const filter = ui.timelineFilter;
  const me = device.role;
  const other = PARTNER[me];
  const filters = [
    { id: 'all', label: '双方' },
    { id: 'mine', label: displayName(state, me) },
    { id: 'partner', label: displayName(state, other) },
  ];
  const days = [];
  let cursor = today;
  while (cursor >= state.startDay) {
    days.push(cursor);
    cursor = addDays(cursor, -1);
  }
  return `<section class="card timeline-card" aria-label="时间线">
    <div class="timeline-head">
      <div><span class="eyebrow">时间线</span><h2 class="section-title">我们的每一天</h2></div>
      <div class="filter-chips" role="group" aria-label="筛选记录">
        ${filters.map((f) => `<button type="button" class="filter-chip ${filter === f.id ? 'is-active' : ''}" data-action="timeline-filter" data-filter="${f.id}" aria-pressed="${filter === f.id}">${esc(f.label)}</button>`).join('')}
      </div>
    </div>
    <div class="timeline-list">${days.map((day) => renderTimelineDay(day, today, filter)).join('')}</div>
  </section>`;
}

// ---------- render: me ----------

function renderMe(today) {
  const me = device.role;
  const meName = displayName(state, me);
  const progress = levelProgress(state.cat.totalXp);
  const totalCompleted = countCompletedDays(today);
  const joinedDays = daysBetween(state.startDay, today) + 1;
  return `<div class="page page-me">
    <div class="page-head"><div><span class="eyebrow">我</span><h1 class="page-title">我的小屋</h1></div></div>

    <section class="card profile-card" aria-label="我的资料">
      <div class="profile-banner" aria-hidden="true"><span>💗</span><span>✨</span><span>🐾</span></div>
      <div class="profile-body">
        <div class="profile-top">
          ${avatarHtml(me, 'large')}
          <div class="profile-meta">
            <span class="eyebrow">我的身份</span>
            <h2 class="profile-name">${esc(meName)} <span class="role-pill role-pill-${me}">${ROLE_LABELS[me]}</span></h2>
            <p class="muted small">角色第一版不可更换；昵称可以随时改。</p>
          </div>
        </div>
        <form id="nickname-form" class="nickname-form" novalidate>
          <label class="field-label" for="nickname-input">改昵称</label>
          <div class="inline-input-row">
            <input id="nickname-input" name="nickname" class="text-input" type="text" maxlength="${MAX_NICKNAME_LENGTH}" value="${esc(meName)}" autocomplete="nickname" placeholder="你的昵称">
            <button type="submit" class="btn btn-soft">保存昵称</button>
          </div>
        </form>
      </div>
    </section>

    <section class="card couple-card" aria-label="我们的小屋">
      <div class="section-head">
        <div><span class="eyebrow">我们的小屋</span><h2 class="section-title">两个人的小账本</h2></div>
        <span class="soft-pill">${ROLE_LABELS[me]}视角</span>
      </div>
      <div class="couple-stats">
        <div class="couple-stat"><span>在一起</span><strong>第 ${joinedDays} 天</strong></div>
        <div class="couple-stat"><span>一起完成</span><strong>${totalCompleted} 天</strong></div>
        <div class="couple-stat"><span>最长连续</span><strong>${state.streak?.longest ?? longestStreak(state, today)} 天</strong></div>
        <div class="couple-stat"><span>金币</span><strong>${state.cat.coins} 枚</strong></div>
        <div class="couple-stat"><span>累计经验</span><strong>${state.cat.totalXp} XP</strong></div>
        <div class="couple-stat"><span>小猫等级</span><strong>Lv.${progress.level}</strong></div>
      </div>
      <p class="couple-note">小屋从 ${formatFullDay(state.startDay)} 开始 · 小猫现在 ${state.cat.satiety}/${SATIETY_MAX} 饱食度</p>
    </section>

    <section class="card rules-card" aria-label="第一版规则速查">
      <details>
        <summary><span>📖 第一版规则速查</span><small>点开看看</small></summary>
        <ul class="rules-list">
          <li>每天北京时间 00:00 先扣 ${DAILY_DRAIN} 点饱食度，最低 0、上限 ${SATIETY_MAX}；首次使用当天从 ${SATIETY_MAX} 开始。</li>
          <li>每人每天可签到一次：今天第 1 个人签到 +${FIRST_CHECKIN_SATIETY} 饱食度，第 2 个人签到再 +${SECOND_CHECKIN_SATIETY}，双方都签到当天合计 +${BOTH_CHECKIN_SATIETY}。</li>
          <li>双方都签到才算完成：金币 +10；连续天数每满 ${COIN_BONUS_EVERY} 天（第 7、14、21… 天）额外 +5 金币。</li>
          <li>连续经验：第 1–7 天每天 +1，第 8–14 天每天 +2，第 15–21 天每天 +3，之后每 7 天区间再 +1；断签归零，保留历史最长连续。</li>
          <li>经验按累计总经验升级、不扣经验：Lv.1 需 1，Lv.2 需 11，Lv.3 需 31，Lv.4 需 61，之后每级所需增加 +10（Lv.5 需 101、Lv.6 需 151…）。</li>
          <li>错过一天：次日小猫不高兴、成长暂停（当天不加经验）；今天双方都签到后会重新开心。小猫不会离开，饱食度归零也没事。</li>
          <li>每日任务是两条不同的随机文案，仅展示、不可完成，不影响连续、小猫、金币和经验。</li>
          <li>备注、心情、天气每人各一份、双方互看；仅当天可改，历史只读。大姨妈只有女生能标记，男生只读，不影响小猫。</li>
          <li>金币只收集，没有商店、猫粮；第一版不做照片、定位、评论、点赞、相册、通知提醒。</li>
        </ul>
      </details>
    </section>

    <section class="card proto-card" aria-label="设备与同步">
      <div class="proto-head"><span class="proto-badge">异地联机</span><h2 class="section-title">设备与同步</h2></div>
      <p class="muted small">小猫、签到和记录保存在云端的 Cloudflare Workers KV，每 ${Math.round(SYNC_INTERVAL_MS / 1000)} 秒自动刷新。锁定只会退出本机登录、清掉本机凭证，不会删除两个人的云端记录。</p>
      <div class="proto-actions">
        <button type="button" class="btn btn-soft" data-action="refresh-state">${icon('refresh', 'icon-xs')} 立即刷新</button>
        <button type="button" class="btn btn-ghost" data-action="lock">${icon('lock', 'icon-xs')} 锁定并退出本机</button>
        ${deferredInstallPrompt ? `<button type="button" class="btn btn-soft" data-action="install-app">📲 添加到桌面</button>` : ''}
      </div>
      <p class="mini-note">当前后端：${esc(API_CONFIGURED ? API_BASE_URL : '未配置（请修改 config.js 里的 API_BASE_URL）')}</p>
      <p class="mini-note">📎 正式部署到 HTTPS 后：安卓 / 桌面 Chrome 可在浏览器菜单选择“安装应用 / 添加到主屏幕”；iPhone Safari 选择“分享 → 添加到主屏幕”。</p>
    </section>

    <p class="footer-note">小猫打卡 v${APP_VERSION} · 异地联机 · GitHub Pages + Cloudflare Workers</p>
  </div>`;
}

// ---------- render: modal ----------

function renderModal() {
  const modal = ui.modal;
  if (!modal) return '';

  if (modal.type === 'celebration') {
    const c = modal.completion;
    const progress = levelProgress(state.cat.totalXp);
    const confetti = [
      ['💗', 8, 0, -18], ['✨', 22, 0.15, 12], ['💜', 38, 0.3, -8], ['⭐', 52, 0.05, 20],
      ['🩷', 66, 0.25, -14], ['💖', 80, 0.1, 8], ['🐾', 90, 0.35, -22], ['✨', 15, 0.4, 16],
    ].map(([emoji, x, delay, rot]) => `<span style="--x:${x}%;--d:${delay}s;--r:${rot}deg">${emoji}</span>`).join('');
    return `<div class="modal-backdrop" data-action="modal-backdrop">
      <div class="modal-card celebration-card" role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <div class="confetti" aria-hidden="true">${confetti}</div>
        <div class="celebration-emoji" aria-hidden="true">💞</div>
        <span class="eyebrow">今日完成</span>
        <h2 id="modal-title" class="modal-title">今天也在一起啦！</h2>
        <p class="modal-sub">${esc(displayName(state, 'boy'))} 和 ${esc(displayName(state, 'girl'))} 今天都签到了</p>
        <div class="reward-chips">
          <span class="reward-chip">🪙 金币 +${c.coinsGain}${c.bonusCoins ? `<small>含每满 ${COIN_BONUS_EVERY} 天 +${c.bonusCoins}</small>` : ''}</span>
          <span class="reward-chip">✨ 经验 +${c.xpGain}</span>
          <span class="reward-chip">🔥 连续第 ${c.streakDay} 天</span>
          <span class="reward-chip">🐟 饱食度当天合计 +${BOTH_CHECKIN_SATIETY}</span>
        </div>
        ${c.levelAfter > c.levelBefore
          ? `<p class="level-up">🎉 小猫升级到 Lv.${c.levelAfter} 啦！</p>`
          : `<p class="level-progress-note">距离 Lv.${progress.level + 1} 还差 ${progress.remaining} 经验</p>`}
        <button type="button" class="btn btn-primary btn-wide" data-action="close-modal">和 Ta 贴贴 💗</button>
      </div>
    </div>`;
  }

  return '';
}

// ---------- events: click ----------

function handleApiError(error) {
  if (error instanceof ApiError) {
    if (error.status === 401) {
      handleAuthLost(error.message || '登录已失效，请重新输入口令。');
      return;
    }
    showToast(error.message || '操作失败，请稍后再试', '⚠️');
    return;
  }
  console.error(error);
  showToast('出了点小问题，请稍后再试', '⚠️');
}

function handleAuthLost(message = '登录已失效，请重新输入口令。') {
  if (noteSaveTimer) clearTimeout(noteSaveTimer);
  noteSaveTimer = null;
  noteDirty = false;
  noteSaving = false;
  noteSavePromise = null;
  device.token = null;
  saveDevice();
  state = null;
  ui.modal = null;
  ui.onboardingRole = null;
  ui.busy = false;
  ui.authenticating = false;
  ui.unlockError = false;
  ui.gateError = message;
  render();
}

async function runBusy(fn) {
  if (ui.busy) return;
  ui.busy = true;
  try {
    await fn();
  } catch (error) {
    handleApiError(error);
  } finally {
    ui.busy = false;
  }
}

function setMood(id) {
  return runBusy(async () => {
    const today = beijingDateString(Date.now());
    const current = state.days[today]?.records?.[device.role]?.mood || '';
    const res = await apiUpdateRecord(device.token, { mood: current === id ? '' : id });
    state = normalizeState(res.state);
    render();
  });
}

function setWeather(id) {
  return runBusy(async () => {
    const today = beijingDateString(Date.now());
    const current = state.days[today]?.records?.[device.role]?.weather || '';
    const res = await apiUpdateRecord(device.token, { weather: current === id ? '' : id });
    state = normalizeState(res.state);
    render();
  });
}

function togglePeriod() {
  if (device.role !== 'girl') return;
  return runBusy(async () => {
    const today = beijingDateString(Date.now());
    const current = Boolean(state.days[today]?.records?.girl?.period);
    const res = await apiUpdateRecord(device.token, { period: !current });
    state = normalizeState(res.state);
    render();
    showToast(!current ? '已标记今天的大姨妈' : '已取消标记', '🌸');
  });
}

async function doCheckIn() {
  return runBusy(async () => {
    const res = await apiCheckIn(device.token);
    state = normalizeState(res.state);
    if (res.already) {
      showToast('今天已经签到过啦', '💭');
      render();
      return;
    }
    if (res.newlyCompleted && res.completion) {
      ui.modal = { type: 'celebration', completion: res.completion };
      render();
      return;
    }
    const actual = Number(res.satietyActual) || 0;
    const offer = Number(res.satietyOffer) || 0;
    if (actual >= offer && offer > 0) showToast(`签到成功 · 饱食度 +${offer}`, '💗');
    else if (actual > 0) showToast(`签到成功 · 饱食度 +${actual}（已满 ${SATIETY_MAX}）`, '💗');
    else showToast('签到成功 · 饱食度已经满啦', '💗');
    render();
  });
}

async function refreshState({ silent = true, forceRender = false } = {}) {
  if (!device.token || !state || noteDirty || noteSaving) return false;
  const before = JSON.stringify(state);
  try {
    const res = await apiGetState(device.token);
    // Do not overwrite local edits or a newer mutation with an older poll.
    if (JSON.stringify(state) !== before || noteDirty || noteSaving) return false;
    const next = normalizeState(res.state);
    const changed = JSON.stringify(next) !== JSON.stringify(state);
    if (!changed && !forceRender) return false;
    if (changed) {
      const today = beijingDateString(Date.now());
      const oldDay = lastRenderedDay;
      state = next;
      if (oldDay && today !== oldDay) {
        if (ui.selectedDay === oldDay || ui.selectedDay === null) ui.selectedDay = today;
        const oldMonth = monthOfDay(oldDay);
        if (ui.calendarMonth.year === oldMonth.year && ui.calendarMonth.month === oldMonth.month) {
          ui.calendarMonth = monthOfDay(today);
        }
      }
    }
    render();
    return true;
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      handleAuthLost(error.message || '登录已失效，请重新输入口令。');
      return false;
    }
    if (!silent) handleApiError(error);
    return false;
  }
}

async function syncTick() {
  if (polling || !device.token || !state || ui.busy || ui.modal || noteDirty || noteSaving) return;
  if (!device.role || !state.profiles?.[device.role]?.nickname) return;
  if (document.hidden) return;
  polling = true;
  try {
    await refreshState({ silent: true });
  } finally {
    polling = false;
  }
}

function changeMonth(delta) {
  const base = new Date(Date.UTC(ui.calendarMonth.year, ui.calendarMonth.month + delta, 1));
  ui.calendarMonth = { year: base.getUTCFullYear(), month: base.getUTCMonth() };
  const today = beijingDateString(Date.now());
  const current = monthOfDay(today);
  ui.selectedDay = ui.calendarMonth.year === current.year && ui.calendarMonth.month === current.month ? today : null;
  render();
}

async function lockApp() {
  if (ui.busy) return;
  ui.busy = true;
  try {
    await flushNoteSave({ silent: true });
    if (device.token) {
      try {
        await apiLogout(device.token);
      } catch {
        // Logging out locally is what matters for this device; token expires anyway.
      }
    }
  } finally {
    if (noteSaveTimer) clearTimeout(noteSaveTimer);
    noteSaveTimer = null;
    noteDirty = false;
    noteSaving = false;
    noteSavePromise = null;
    device.token = null;
    saveDevice();
    state = null;
    ui.modal = null;
    ui.unlockError = false;
    ui.gateError = '';
    ui.onboardingRole = null;
    ui.tab = 'home';
    ui.busy = false;
    window.scrollTo(0, 0);
    render();
  }
}

async function installApp() {
  if (!deferredInstallPrompt) return;
  const promptEvent = deferredInstallPrompt;
  deferredInstallPrompt = null;
  try {
    await promptEvent.prompt();
    await promptEvent.userChoice;
  } catch {
    // user dismissed or browser declined
  }
  render();
}

async function onClick(event) {
  const el = event.target.closest('[data-action]');
  if (!el) return;
  const action = el.dataset.action;
  await flushNoteSave();

  if (!device.token && !['close-modal', 'modal-backdrop'].includes(action)) {
    return;
  }

  switch (action) {
    case 'tab':
      ui.tab = el.dataset.tab;
      window.scrollTo(0, 0);
      render();
      break;
    case 'choose-onboarding-role':
      if (device.role) return;
      ui.onboardingRole = el.dataset.role;
      ui.focusId = 'onboard-nickname';
      render();
      break;
    case 'onboarding-back':
      if (device.role) return;
      ui.onboardingRole = null;
      render();
      break;
    case 'checkin':
      await doCheckIn();
      break;
    case 'set-mood':
      await setMood(el.dataset.mood);
      break;
    case 'set-weather':
      await setWeather(el.dataset.weather);
      break;
    case 'toggle-period':
      await togglePeriod();
      break;
    case 'memories-view':
      ui.memoriesView = el.dataset.view;
      window.scrollTo(0, 0);
      render();
      break;
    case 'cal-prev':
      changeMonth(-1);
      break;
    case 'cal-next':
      changeMonth(1);
      break;
    case 'cal-today': {
      const today = beijingDateString(Date.now());
      ui.calendarMonth = monthOfDay(today);
      ui.selectedDay = today;
      render();
      break;
    }
    case 'select-day':
      ui.selectedDay = el.dataset.day;
      render();
      break;
    case 'timeline-filter':
      ui.timelineFilter = el.dataset.filter;
      render();
      break;
    case 'go-record-today':
      ui.tab = 'home';
      ui.scrollTarget = 'today-record';
      render();
      break;
    case 'lock':
      await lockApp();
      break;
    case 'refresh-state':
      if (ui.busy) break;
      ui.busy = true;
      try {
        const changed = await refreshState({ silent: false });
        showToast(changed ? '已更新到最新状态' : '已经是最新啦', changed ? '🔄' : '✨');
      } finally {
        ui.busy = false;
      }
      break;
    case 'close-modal':
      ui.modal = null;
      render();
      break;
    case 'modal-backdrop':
      if (event.target === el) {
        ui.modal = null;
        render();
      }
      break;
    case 'install-app':
      await installApp();
      break;
    default:
      break;
  }
}

// ---------- events: submit / input ----------

async function onSubmit(event) {
  const form = event.target;
  if (!form || !form.id) return;
  event.preventDefault();
  await flushNoteSave();
  if (ui.authenticating) return;

  if (form.id === 'unlock-form') {
    const input = form.elements.passcode;
    const passcode = input ? input.value : '';
    if (!passcode) {
      ui.gateError = '先输入共享口令哦。';
      ui.unlockError = false;
      ui.focusId = 'unlock-input';
      render();
      return;
    }
    ui.authenticating = true;
    ui.gateError = '';
    ui.unlockError = false;
    try {
      const res = await apiLogin(passcode, device.role);
      device.token = res.token;
      saveDevice();
      state = normalizeState(res.state);
      if (noteSaveTimer) clearTimeout(noteSaveTimer);
      noteSaveTimer = null;
      noteDirty = false;
      noteSaving = false;
      noteSavePromise = null;
      ui.unlockError = false;
      ui.gateError = '';
      if (!device.role) {
        ui.onboardingRole = null;
      } else if (!state.profiles?.[device.role]?.nickname) {
        ui.onboardingRole = device.role;
      } else {
        ui.onboardingRole = null;
        ui.tab = 'home';
      }
      window.scrollTo(0, 0);
      render();
    } catch (error) {
      if (error instanceof ApiError) {
        ui.unlockError = error.code === 'invalid_passcode';
        ui.gateError = error.code === 'invalid_passcode' ? '口令不对，再想想～' : error.message;
      } else {
        console.error(error);
        ui.unlockError = false;
        ui.gateError = '进入失败，请稍后再试。';
      }
      ui.focusId = 'unlock-input';
      render();
    } finally {
      ui.authenticating = false;
    }
    return;
  }

  if (form.id === 'onboard-form') {
    if (ui.busy || !device.token) return;
    const role = ui.onboardingRole || device.role;
    if (!role) return;
    const input = form.elements.nickname;
    const nickname = input ? input.value.trim() : '';
    if (!nickname) {
      showToast('先填一个昵称吧', '✏️');
      if (input) input.focus();
      return;
    }
    ui.busy = true;
    try {
      const res = await apiUpdateProfile(device.token, { nickname, role });
      state = normalizeState(res.state);
      device.role = role;
      saveDevice();
      ui.onboardingRole = null;
      ui.tab = 'home';
      window.scrollTo(0, 0);
      render();
      showToast(`欢迎你，${state.profiles[role].nickname}`, '🎉');
    } catch (error) {
      handleApiError(error);
    } finally {
      ui.busy = false;
    }
    return;
  }

  if (form.id === 'nickname-form') {
    if (ui.busy || !device.token) return;
    const input = form.elements.nickname;
    const nickname = input ? input.value.trim() : '';
    if (!nickname) {
      showToast('昵称不能为空哦', '✏️');
      if (input) input.focus();
      return;
    }
    ui.busy = true;
    try {
      const res = await apiUpdateProfile(device.token, { nickname });
      state = normalizeState(res.state);
      render();
      showToast('昵称已更新', '✨');
    } catch (error) {
      handleApiError(error);
    } finally {
      ui.busy = false;
    }
    return;
  }
}

function onInput(event) {
  const target = event.target;
  if (!target || !target.matches || !target.matches('[data-record-note]')) return;
  if (!state || !device.role || !device.token) return;
  const today = beijingDateString(Date.now());
  const record = state.days?.[today]?.records?.[device.role];
  if (!record) return;
  record.note = target.value.slice(0, MAX_NOTE_LENGTH);
  record.updatedAt = Date.now();
  noteDirty = true;
  const counter = document.getElementById('note-count');
  if (counter) counter.textContent = `${target.value.length}/${MAX_NOTE_LENGTH}`;
  setSavedState('保存中…', true);
  scheduleNoteSave();
}

function onBlurCapture(event) {
  if (event.target?.matches?.('[data-record-note]')) flushNoteSave({ silent: true });
}

// ---------- sync / lifecycle ----------

function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  if (!location.protocol.startsWith('http')) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // Local file:// previews or unsupported browsers simply skip offline caching.
    });
  });
}

function bindEvents() {
  app.addEventListener('click', onClick);
  app.addEventListener('submit', onSubmit);
  app.addEventListener('input', onInput);
  app.addEventListener('blur', onBlurCapture, true);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) flushNoteSave({ keepalive: true, silent: true });
    else syncTick();
  });
  window.addEventListener('focus', () => {
    syncTick();
  });
  window.addEventListener('beforeunload', () => {
    flushNoteSave({ keepalive: true, silent: true });
  });
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredInstallPrompt = event;
    if (state && device.token) render();
  });
  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    if (state && device.token) render();
    showToast('已经添加到桌面啦', '🎉');
  });
}

async function init() {
  device = loadDevice();
  bindEvents();
  registerServiceWorker();

  if (device.token) {
    try {
      const res = await apiGetState(device.token);
      state = normalizeState(res.state);
    } catch (error) {
      device.token = null;
      saveDevice();
      state = null;
      if (error instanceof ApiError) {
        ui.gateError = error.status === 401 ? '登录已过期，请重新输入口令。' : error.message;
      } else {
        ui.gateError = '连接后端失败，请稍后再试。';
      }
    }
  }

  render();
  setInterval(syncTick, SYNC_INTERVAL_MS);
}

init().catch((error) => {
  console.error(error);
  device.token = null;
  state = null;
  ui.gateError = '打开失败，请刷新页面重试。';
  render();
});
