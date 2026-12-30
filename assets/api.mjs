// 后端 API 客户端。后端地址来自根目录的 config.js：
//   window.COUPLE_CHECKIN_CONFIG = { API_BASE_URL: "https://xxx.deno.dev" }
// 前端只保存登录 token 和本机角色，不再保存共享状态或口令哈希。

const config = window.COUPLE_CHECKIN_CONFIG || {};
const rawBaseUrl = typeof config.API_BASE_URL === 'string' ? config.API_BASE_URL.trim() : '';

export const API_BASE_URL = rawBaseUrl.replace(/\/+$/g, '');
export const API_CONFIGURED = Boolean(API_BASE_URL) && !API_BASE_URL.includes('YOUR-PROJECT');

export class ApiError extends Error {
  constructor(message, { status = 0, code = '', data = null } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.data = data;
  }
}

async function request(path, { method = 'GET', body, token, keepalive = false } = {}) {
  if (!API_CONFIGURED) {
    throw new ApiError('还没有配置后端地址。请先修改 config.js 里的 API_BASE_URL。', {
      code: 'missing_api_base',
    });
  }

  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: 'no-store',
      keepalive,
    });
  } catch {
    throw new ApiError('连不上后端服务，请检查网络或稍后再试。', { code: 'network_error' });
  }

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    // 下面统一报错
  }

  if (!response.ok) {
    const code = payload?.error?.code || `http_${response.status}`;
    let message = payload?.error?.message;
    if (!message && response.status === 401) message = '登录已失效，请重新输入口令。';
    if (!message) message = `请求失败（${response.status}）`;
    throw new ApiError(message, { status: response.status, code, data: payload });
  }
  if (!payload || payload.ok === false) {
    throw new ApiError(payload?.error?.message || '后端返回了无法识别的数据。', {
      status: response.status,
      code: payload?.error?.code || 'bad_response',
      data: payload,
    });
  }
  return payload;
}

export function apiLogin(passcode, role = null) {
  return request('/api/login', {
    method: 'POST',
    body: { passcode, ...(role ? { role } : {}) },
  });
}

export function apiLogout(token) {
  return request('/api/logout', { method: 'POST', body: {}, token });
}

export function apiGetState(token) {
  return request('/api/state', { method: 'GET', token });
}

export function apiUpdateProfile(token, payload) {
  return request('/api/profile', { method: 'POST', body: payload, token });
}

export function apiCheckIn(token) {
  return request('/api/checkin', { method: 'POST', body: {}, token });
}

export function apiUpdateRecord(token, patch, { keepalive = false } = {}) {
  return request('/api/record', { method: 'POST', body: patch, token, keepalive });
}
