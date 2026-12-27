import * as WebBrowser from 'expo-web-browser';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState, Linking, NativeModules, Platform } from 'react-native';
import {
  API_BASE_URL,
  apiV1Request,
  authPostRequest,
  clearAllStoredAuth,
  getStoredJwtToken,
  getStoredSessionToken,
  getStoredTenantId,
  refreshJwtFromSession,
  setStoredTenantId,
  setStoredTokens,
} from '../api/client';
import { MePayload, TenantSummary } from '../api/types';

WebBrowser.maybeCompleteAuthSession();

interface AuthActionResult {
  ok: boolean;
  requiresEmailVerification?: boolean;
  cancelled?: boolean;
  error?: string;
}

interface AuthContextValue {
  booting: boolean;
  isAuthenticated: boolean;
  meData: MePayload | null;
  tenants: TenantSummary[];
  activeTenantId: string;
  activeTenant: TenantSummary | null;
  isTenantAdmin: boolean;
  isSuperAdmin: boolean;
  isOperator: boolean;
  selectTenant: (tenantId: string) => Promise<void>;
  refreshMe: () => Promise<boolean>;
  signIn: (email: string, password: string) => Promise<AuthActionResult>;
  signInWithGoogle: () => Promise<AuthActionResult>;
  signUp: (name: string, email: string, password: string) => Promise<AuthActionResult>;
  verifyEmailOtp: (email: string, otp: string) => Promise<AuthActionResult>;
  resendOtp: (
    email: string,
    type: 'email-verification' | 'forget-password',
  ) => Promise<AuthActionResult>;
  resetPasswordWithOtp: (
    email: string,
    otp: string,
    newPassword: string,
  ) => Promise<AuthActionResult>;
  createTenant: (
    name: string,
    preferredCurrency: 'BDT' | 'USD',
  ) => Promise<AuthActionResult>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function deriveExpoGoRedirectFromScriptUrl(): string | null {
  try {
    const sourceCode = (
      NativeModules as { SourceCode?: { scriptURL?: unknown } }
    )?.SourceCode;
    const scriptUrl =
      typeof sourceCode?.scriptURL === 'string' ? sourceCode.scriptURL : '';
    if (!scriptUrl || !scriptUrl.startsWith('http')) {
      return null;
    }
    const parsed = new URL(scriptUrl);
    if (!parsed.host) return null;
    // Both LAN (http://192.168.x.x:8081) and Expo Go tunnels (https://*.exp.direct) use exp://
    return `exp://${parsed.host}/--/auth-callback`;
  } catch {
    return null;
  }
}

async function resolveMobileAuthRedirectUrl(): Promise<string> {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    return `${window.location.origin}/`;
  }
  const initialUrl = await Linking.getInitialURL().catch(() => null);
  if (
    initialUrl &&
    (initialUrl.startsWith('exp://') || initialUrl.startsWith('exps://'))
  ) {
    const cleanBase = initialUrl.split('?')[0].replace(/\/+$/, '');
    const root = cleanBase.includes('/--/')
      ? cleanBase.split('/--/')[0]
      : cleanBase;
    return `${root}/--/auth-callback`;
  }
  const expoGoUrl = deriveExpoGoRedirectFromScriptUrl();
  if (expoGoUrl) {
    return expoGoUrl;
  }
  return 'aifeedhq://auth-callback';
}

function extractOauthCallbackParams(rawUrl: string): {
  code: string;
  oauthError: string;
} {
  try {
    const parsed = new URL(rawUrl);
    return {
      code: parsed.searchParams.get('code')?.trim() || '',
      oauthError: parsed.searchParams.get('oauthError')?.trim() || '',
    };
  } catch {
    const codeMatch = rawUrl.match(/[?&]code=([^&]+)/);
    const errMatch = rawUrl.match(/[?&]oauthError=([^&]+)/);
    return {
      code: codeMatch ? decodeURIComponent(codeMatch[1]) : '',
      oauthError: errMatch ? decodeURIComponent(errMatch[1]) : '',
    };
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [booting, setBooting] = useState(true);
  const [meData, setMeData] = useState<MePayload | null>(null);
  const [tenants, setTenants] = useState<TenantSummary[]>([]);
  const [activeTenantId, setActiveTenantId] = useState('');
  const redeemedCodesRef = useRef<Set<string>>(new Set());

  const refreshMe = useCallback(async (): Promise<boolean> => {
    const res = await apiV1Request<MePayload>('/api/v1/me');
    if (!res.ok || !res.data) {
      return false;
    }

    const payload = res.data;
    const savedId = await getStoredTenantId();
    const resolvedTenantId =
      payload.tenants.find((t) => t.id === savedId)?.id ||
      payload.tenants[0]?.id ||
      '';

    await setStoredTenantId(resolvedTenantId);
    setMeData(payload);
    setTenants(payload.tenants);
    setActiveTenantId(resolvedTenantId);
    return true;
  }, []);

  const exchangeMobileOauthCode = useCallback(
    async (code: string): Promise<AuthActionResult> => {
      const cleanCode = code.trim();
      if (!cleanCode) {
        return { ok: false, error: 'Missing Google sign-in code.' };
      }
      if (redeemedCodesRef.current.has(cleanCode)) {
        return { ok: true };
      }
      redeemedCodesRef.current.add(cleanCode);

      const res = await authPostRequest<{
        ok?: boolean;
        data?: { sessionToken?: string; jwtToken?: string };
      }>('/api/v1/auth/google/mobile-exchange', { code: cleanCode });

      const sessionToken = res.data?.data?.sessionToken?.trim() || '';
      const jwtToken = res.data?.data?.jwtToken?.trim() || '';
      if (!res.ok || !sessionToken) {
        return {
          ok: false,
          error:
            res.errorMessage || 'Failed to complete Google authentication.',
        };
      }

      await setStoredTokens({
        sessionToken,
        ...(jwtToken ? { jwtToken } : {}),
      });
      if (!jwtToken) {
        await refreshJwtFromSession();
      }
      const loaded = await refreshMe();
      if (!loaded) {
        return {
          ok: false,
          error: 'Google sign-in succeeded, but could not load profile.',
        };
      }
      return { ok: true };
    },
    [refreshMe],
  );

  useEffect(() => {
    const sub = Linking.addEventListener('url', ({ url }) => {
      const { code } = extractOauthCallbackParams(url);
      if (code) {
        void exchangeMobileOauthCode(code);
      }
    });
    return () => {
      sub.remove();
    };
  }, [exchangeMobileOauthCode]);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        if (Platform.OS === 'web' && typeof window !== 'undefined') {
          const params = new URLSearchParams(window.location.search);
          const webCode = params.get('code')?.trim() || '';
          if (webCode) {
            window.history.replaceState({}, '', window.location.pathname || '/');
            await exchangeMobileOauthCode(webCode);
            return;
          }
        }
        const [sessionToken, jwtToken] = await Promise.all([
          getStoredSessionToken(),
          getStoredJwtToken(),
        ]);
        if (sessionToken || jwtToken) {
          const ok = await refreshMe();
          if (!ok && active) {
            await clearAllStoredAuth();
            setMeData(null);
            setTenants([]);
            setActiveTenantId('');
          }
        }
      } finally {
        if (active) setBooting(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [exchangeMobileOauthCode, refreshMe]);

  const captureTokensFromAuthResponse = useCallback(
    async (headers: Headers, data: Record<string, unknown> | null) => {
      const headerSession = headers.get('set-auth-token')?.trim() || '';
      const bodySession = typeof data?.token === 'string' ? data.token.trim() : '';
      const sessionToken = headerSession || bodySession;
      const headerJwt = headers.get('set-auth-jwt')?.trim() || '';

      if (sessionToken || headerJwt) {
        await setStoredTokens({
          ...(sessionToken ? { sessionToken } : {}),
          ...(headerJwt ? { jwtToken: headerJwt } : {}),
        });
      }
      if (!headerJwt && sessionToken) {
        await refreshJwtFromSession();
      }
    },
    [],
  );

  const signIn = useCallback(
    async (email: string, password: string): Promise<AuthActionResult> => {
      const res = await authPostRequest<Record<string, unknown>>(
        '/api/auth/sign-in/email',
        {
          email: email.trim().toLowerCase(),
          password,
        },
      );

      if (!res.ok) {
        const msg = res.errorMessage || 'Invalid email or password';
        const unverified = msg.toLowerCase().includes('verify');
        return { ok: false, requiresEmailVerification: unverified, error: msg };
      }

      await captureTokensFromAuthResponse(res.headers, res.data);
      const loaded = await refreshMe();
      if (!loaded) {
        return {
          ok: false,
          error: 'Signed in, but could not load account profile.',
        };
      }
      return { ok: true };
    },
    [captureTokensFromAuthResponse, refreshMe],
  );

  const signInWithGoogle = useCallback(async (): Promise<AuthActionResult> => {
    let pollTimer: ReturnType<typeof setInterval> | null = null;
    try {
      const providerCheck = await fetch(`${API_BASE_URL}/api/v1/auth/providers`).catch(
        () => null,
      );
      if (providerCheck?.ok) {
        const json = (await providerCheck.json().catch(() => null)) as {
          ok?: boolean;
          data?: { google?: boolean };
        } | null;
        if (json?.ok && json.data?.google === false) {
          return {
            ok: false,
            error:
              'Google OAuth is not configured on api.aifeedhq.com yet.',
          };
        }
      }

      const initRes = await authPostRequest<{
        ok?: boolean;
        data?: { pollId?: string };
      }>('/api/v1/auth/google/mobile-init', {});
      const pollId = initRes.data?.data?.pollId?.trim() || '';

      const redirectUrl = await resolveMobileAuthRedirectUrl();
      const startUrl = `${API_BASE_URL}/api/v1/auth/google/mobile-start?redirect=${encodeURIComponent(
        redirectUrl,
      )}${pollId ? `&pollId=${encodeURIComponent(pollId)}` : ''}`;

      let settled = false;
      const exchangeRef: { promise: Promise<AuthActionResult> | null } = {
        promise: null,
      };
      const pollOnce = async (): Promise<AuthActionResult | null> => {
        if (exchangeRef.promise) return exchangeRef.promise;
        if (!pollId || settled) return null;
        const pollRes = await fetch(
          `${API_BASE_URL}/api/v1/auth/google/mobile-poll?pollId=${encodeURIComponent(
            pollId,
          )}`,
        ).catch(() => null);
        if (!pollRes?.ok) return null;
        const pollJson = (await pollRes.json().catch(() => null)) as {
          ok?: boolean;
          data?: { status?: string; code?: string };
        } | null;
        const readyCode = pollJson?.data?.code?.trim() || '';
        if (pollJson?.data?.status === 'ready' && readyCode) {
          if (pollTimer) {
            clearInterval(pollTimer);
            pollTimer = null;
          }
          if (!exchangeRef.promise) {
            exchangeRef.promise = exchangeMobileOauthCode(readyCode).then((res) => {
              if (res.ok) {
                settled = true;
                if (Platform.OS === 'ios') {
                  void WebBrowser.dismissBrowser().catch(() => undefined);
                }
              }
              return res;
            });
          }
          return exchangeRef.promise;
        }
        return null;
      };

      const appStateSub = AppState.addEventListener('change', (nextState) => {
        if (nextState === 'active' && !settled) {
          void pollOnce();
        }
      });

      if (pollId) {
        pollTimer = setInterval(() => {
          if (!settled) {
            void pollOnce();
          }
        }, 1200);
      }

      let result: WebBrowser.WebBrowserAuthSessionResult;
      try {
        result = await WebBrowser.openAuthSessionAsync(startUrl, redirectUrl);
      } finally {
        if (pollTimer) {
          clearInterval(pollTimer);
          pollTimer = null;
        }
        appStateSub.remove();
      }

      if (exchangeRef.promise) {
        const completed = await exchangeRef.promise;
        if (completed.ok || completed.error) {
          return completed;
        }
      }

      if (settled) {
        return { ok: true };
      }

      if (result.type === 'success' && result.url) {
        const { code, oauthError } = extractOauthCallbackParams(result.url);
        if (oauthError) {
          return {
            ok: false,
            error:
              oauthError === 'google_not_configured'
                ? 'Google OAuth keys are missing on the backend.'
                : `Google sign-in failed (${oauthError}).`,
          };
        }
        if (code) {
          return exchangeMobileOauthCode(code);
        }
      }

      // Final poll check in case user tapped X or Chrome blocked deep-link redirect
      const finalPoll = await pollOnce();
      if (finalPoll) {
        return finalPoll;
      }

      if (result.type === 'cancel' || result.type === 'dismiss') {
        return { ok: false, cancelled: true };
      }

      return {
        ok: false,
        error: 'Google authentication did not complete. Please try again.',
      };
    } catch (err) {
      return {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : 'Could not launch Google Sign-In.',
      };
    } finally {
      if (pollTimer) {
        clearInterval(pollTimer);
        pollTimer = null;
      }
    }
  }, [exchangeMobileOauthCode]);

  const signUp = useCallback(
    async (
      name: string,
      email: string,
      password: string,
    ): Promise<AuthActionResult> => {
      const res = await authPostRequest<Record<string, unknown>>(
        '/api/auth/sign-up/email',
        {
          name: name.trim(),
          email: email.trim().toLowerCase(),
          password,
        },
      );

      if (!res.ok) {
        return { ok: false, error: res.errorMessage || 'Registration failed' };
      }

      const userObj = res.data?.user as { emailVerified?: boolean } | undefined;
      if (userObj && userObj.emailVerified === false) {
        await clearAllStoredAuth();
        return { ok: true, requiresEmailVerification: true };
      }
      await captureTokensFromAuthResponse(res.headers, res.data);
      const loaded = await refreshMe();
      if (!loaded) {
        return { ok: true, requiresEmailVerification: true };
      }
      return { ok: true };
    },
    [captureTokensFromAuthResponse, refreshMe],
  );

  const verifyEmailOtp = useCallback(
    async (email: string, otp: string): Promise<AuthActionResult> => {
      const res = await authPostRequest<Record<string, unknown>>(
        '/api/auth/email-otp/verify-email',
        {
          email: email.trim().toLowerCase(),
          otp: otp.trim(),
        },
      );

      if (!res.ok) {
        return {
          ok: false,
          error: res.errorMessage || 'Invalid or expired verification code',
        };
      }

      await captureTokensFromAuthResponse(res.headers, res.data);
      const loaded = await refreshMe();
      return loaded
        ? { ok: true }
        : {
            ok: false,
            error: 'Email verified. Please sign in with your password.',
          };
    },
    [captureTokensFromAuthResponse, refreshMe],
  );

  const resendOtp = useCallback(
    async (
      email: string,
      type: 'email-verification' | 'forget-password',
    ): Promise<AuthActionResult> => {
      const endpoint =
        type === 'forget-password'
          ? '/api/auth/forget-password/email-otp'
          : '/api/auth/email-otp/send-verification-otp';
      const body =
        type === 'forget-password'
          ? { email: email.trim().toLowerCase() }
          : { email: email.trim().toLowerCase(), type };
      const res = await authPostRequest(endpoint, body);
      return res.ok
        ? { ok: true }
        : { ok: false, error: res.errorMessage || 'Could not send OTP email' };
    },
    [],
  );

  const resetPasswordWithOtp = useCallback(
    async (
      email: string,
      otp: string,
      newPassword: string,
    ): Promise<AuthActionResult> => {
      const res = await authPostRequest('/api/auth/email-otp/reset-password', {
        email: email.trim().toLowerCase(),
        otp: otp.trim(),
        password: newPassword,
      });
      return res.ok
        ? { ok: true }
        : { ok: false, error: res.errorMessage || 'Could not reset password' };
    },
    [],
  );

  const selectTenant = useCallback(async (tenantId: string) => {
    setActiveTenantId(tenantId);
    await setStoredTenantId(tenantId);
  }, []);

  const createTenant = useCallback(
    async (
      name: string,
      preferredCurrency: 'BDT' | 'USD',
    ): Promise<AuthActionResult> => {
      const res = await apiV1Request<{ tenant: TenantSummary }>('/api/v1/tenants', {
        method: 'POST',
        body: { name: name.trim(), preferredCurrency },
      });
      if (!res.ok || !res.data?.tenant) {
        return { ok: false, error: res.errorMessage || 'Failed to create organization' };
      }
      await setStoredTenantId(res.data.tenant.id);
      await refreshMe();
      return { ok: true };
    },
    [refreshMe],
  );

  const signOut = useCallback(async () => {
    const sessionToken = await getStoredSessionToken();
    if (sessionToken) {
      await authPostRequest('/api/auth/sign-out', {}, { bearerToken: sessionToken });
    }
    await clearAllStoredAuth();
    setMeData(null);
    setTenants([]);
    setActiveTenantId('');
  }, []);

  const activeTenant = useMemo(
    () => tenants.find((t) => t.id === activeTenantId) || tenants[0] || null,
    [tenants, activeTenantId],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      booting,
      isAuthenticated: Boolean(meData?.user?.id),
      meData,
      tenants,
      activeTenantId,
      activeTenant,
      isTenantAdmin: activeTenant?.role === 'TENANT_ADMIN',
      isSuperAdmin: meData?.user.platformRole === 'SUPER_ADMIN',
      isOperator:
        meData?.user.platformRole === 'SUPER_ADMIN' ||
        meData?.user.platformRole === 'PLATFORM_OPERATOR',
      selectTenant,
      refreshMe,
      signIn,
      signInWithGoogle,
      signUp,
      verifyEmailOtp,
      resendOtp,
      resetPasswordWithOtp,
      createTenant,
      signOut,
    }),
    [
      booting,
      meData,
      tenants,
      activeTenantId,
      activeTenant,
      selectTenant,
      refreshMe,
      signIn,
      signInWithGoogle,
      signUp,
      verifyEmailOtp,
      resendOtp,
      resetPasswordWithOtp,
      createTenant,
      signOut,
    ],
  );

  return React.createElement(AuthContext.Provider, { value }, children);
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
