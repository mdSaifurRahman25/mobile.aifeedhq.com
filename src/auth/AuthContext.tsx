import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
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

interface AuthActionResult {
  ok: boolean;
  requiresEmailVerification?: boolean;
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

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [booting, setBooting] = useState(true);
  const [meData, setMeData] = useState<MePayload | null>(null);
  const [tenants, setTenants] = useState<TenantSummary[]>([]);
  const [activeTenantId, setActiveTenantId] = useState('');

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

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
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
  }, [refreshMe]);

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

      await captureTokensFromAuthResponse(res.headers, res.data);
      const userObj = res.data?.user as { emailVerified?: boolean } | undefined;
      if (userObj && userObj.emailVerified === false) {
        return { ok: true, requiresEmailVerification: true };
      }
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
