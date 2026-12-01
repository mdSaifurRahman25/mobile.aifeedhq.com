import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { getDeviceTimeZone } from '../utils/timezone';

export const API_BASE_URL = (
  process.env.EXPO_PUBLIC_API_URL?.trim() || 'https://api.aifeedhq.com'
).replace(/\/+$/, '');

const KEY_SESSION_TOKEN = 'aifeedhq_session_token';
const KEY_JWT_TOKEN = 'aifeedhq_jwt_token';
const KEY_TENANT_ID = 'aifeedhq_active_tenant_id';

let memoryStore: Record<string, string> = {};

async function readSecret(key: string): Promise<string> {
  try {
    if (Platform.OS === 'web') {
      return typeof window !== 'undefined'
        ? window.localStorage.getItem(key) || ''
        : '';
    }
    return (await SecureStore.getItemAsync(key)) || '';
  } catch {
    return memoryStore[key] || '';
  }
}

async function writeSecret(key: string, value: string): Promise<void> {
  if (value) {
    memoryStore[key] = value;
  } else {
    delete memoryStore[key];
  }
  try {
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined') {
        if (value) window.localStorage.setItem(key, value);
        else window.localStorage.removeItem(key);
      }
      return;
    }
    if (value) {
      await SecureStore.setItemAsync(key, value);
    } else {
      await SecureStore.deleteItemAsync(key);
    }
  } catch {
    // Fallback remains in memory for session duration
  }
}

export async function getStoredSessionToken(): Promise<string> {
  return readSecret(KEY_SESSION_TOKEN);
}

export async function getStoredJwtToken(): Promise<string> {
  return readSecret(KEY_JWT_TOKEN);
}

export async function setStoredTokens(params: {
  sessionToken?: string;
  jwtToken?: string;
}): Promise<void> {
  if (params.sessionToken !== undefined) {
    await writeSecret(KEY_SESSION_TOKEN, params.sessionToken);
  }
  if (params.jwtToken !== undefined) {
    await writeSecret(KEY_JWT_TOKEN, params.jwtToken);
  }
}

export async function clearAllStoredAuth(): Promise<void> {
  await Promise.all([
    writeSecret(KEY_SESSION_TOKEN, ''),
    writeSecret(KEY_JWT_TOKEN, ''),
    writeSecret(KEY_TENANT_ID, ''),
  ]);
}

export async function getStoredTenantId(): Promise<string> {
  return readSecret(KEY_TENANT_ID);
}

export async function setStoredTenantId(tenantId: string): Promise<void> {
  await writeSecret(KEY_TENANT_ID, tenantId);
}

export interface ApiResult<T> {
  ok: boolean;
  status: number;
  data: T | null;
  errorMessage: string | null;
  errorCode: string | null;
}

let inFlightJwtRefresh: Promise<string> | null = null;

/**
 * Silently exchanges a stored Better Auth session bearer token for a fresh short-lived JWT.
 */
export async function refreshJwtFromSession(): Promise<string> {
  if (inFlightJwtRefresh) {
    return inFlightJwtRefresh;
  }
  inFlightJwtRefresh = (async () => {
    const sessionToken = await getStoredSessionToken();
    if (!sessionToken) return '';
    try {
      const res = await fetch(`${API_BASE_URL}/api/auth/token`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${sessionToken}`,
        },
      });
      if (!res.ok) return '';
      const json = (await res.json()) as { token?: string };
      const freshJwt = json.token?.trim() || '';
      if (freshJwt) {
        await setStoredTokens({ jwtToken: freshJwt });
      }
      return freshJwt;
    } catch {
      return '';
    } finally {
      inFlightJwtRefresh = null;
    }
  })();
  return inFlightJwtRefresh;
}

export async function authPostRequest<T = Record<string, unknown>>(
  path: string,
  body: Record<string, unknown>,
  options: { bearerToken?: string } = {},
): Promise<{
  ok: boolean;
  status: number;
  data: T | null;
  errorMessage: string | null;
  headers: Headers;
}> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Timezone': getDeviceTimeZone(),
  };
  if (options.bearerToken) {
    headers.Authorization = `Bearer ${options.bearerToken}`;
  }

  try {
    const res = await fetch(`${API_BASE_URL}${path}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    });

    const rawText = await res.text();
    let parsed: Record<string, unknown> | null = null;
    try {
      parsed = rawText ? (JSON.parse(rawText) as Record<string, unknown>) : null;
    } catch {
      parsed = null;
    }

    if (!res.ok) {
      const errMsg =
        (typeof parsed?.message === 'string' && parsed.message) ||
        (parsed?.error &&
        typeof parsed.error === 'object' &&
        'message' in parsed.error &&
        typeof (parsed.error as { message?: unknown }).message === 'string'
          ? (parsed.error as { message: string }).message
          : null) ||
        `Request failed (${res.status})`;

      return {
        ok: false,
        status: res.status,
        data: null,
        errorMessage: errMsg,
        headers: res.headers,
      };
    }

    return {
      ok: true,
      status: res.status,
      data: parsed as T | null,
      errorMessage: null,
      headers: res.headers,
    };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      data: null,
      errorMessage: err instanceof Error ? err.message : 'Network error',
      headers: new Headers(),
    };
  }
}

/**
 * Calls `https://api.aifeedhq.com/api/v1/*` using Bearer JWT + `X-Tenant-Id` + `X-Timezone`.
 * Automatically refreshes the JWT once if `401` occurs and a valid session token is stored.
 */
export async function apiV1Request<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    tenantId?: string;
    body?: Record<string, unknown>;
    retryOnAuthError?: boolean;
  } = {},
): Promise<ApiResult<T>> {
  const retry = options.retryOnAuthError ?? true;
  let jwtToken = await getStoredJwtToken();
  const sessionToken = await getStoredSessionToken();

  if (!jwtToken && sessionToken) {
    jwtToken = await refreshJwtFromSession();
  }

  const bearer = jwtToken || sessionToken;
  const headers: Record<string, string> = {
    'X-Timezone': getDeviceTimeZone(),
  };
  if (bearer) {
    headers.Authorization = `Bearer ${bearer}`;
  }
  if (options.tenantId) {
    headers['X-Tenant-Id'] = options.tenantId;
  }
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  try {
    const res = await fetch(`${API_BASE_URL}${path}`, {
      method: options.method || 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });

    if (res.status === 401 && retry && sessionToken) {
      const freshJwt = await refreshJwtFromSession();
      if (freshJwt && freshJwt !== bearer) {
        return apiV1Request<T>(path, { ...options, retryOnAuthError: false });
      }
    }

    const rawText = await res.text();
    let payload: {
      ok?: boolean;
      data?: T;
      error?: { message?: string; code?: string };
    } | null = null;
    if (rawText) {
      try {
        payload = JSON.parse(rawText) as {
          ok?: boolean;
          data?: T;
          error?: { message?: string; code?: string };
        };
      } catch {
        payload = null;
      }
    }

    if (!res.ok || payload?.ok === false) {
      return {
        ok: false,
        status: res.status,
        data: null,
        errorMessage: payload?.error?.message || `Request failed (${res.status})`,
        errorCode: payload?.error?.code || 'HTTP_ERROR',
      };
    }

    return {
      ok: true,
      status: res.status,
      data: (payload?.data ?? null) as T | null,
      errorMessage: null,
      errorCode: null,
    };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      data: null,
      errorMessage:
        err instanceof Error
          ? err.message
          : 'Could not reach api.aifeedhq.com. Check your internet connection.',
      errorCode: 'NETWORK_ERROR',
    };
  }
}
