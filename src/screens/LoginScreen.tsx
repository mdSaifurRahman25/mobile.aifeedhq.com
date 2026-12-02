import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../auth/AuthContext';
import { Field, NoticeBanner, PrimaryButton } from '../components/FormPrimitives';
import { useTheme } from '../theme/tokens';
import { getDeviceTimeZone } from '../utils/timezone';

type AuthMode = 'login' | 'register' | 'verify-otp' | 'forgot-otp';

export function LoginScreen() {
  const { palette, cycleThemeMode, themeMode } = useTheme();
  const {
    signIn,
    signInWithGoogle,
    signUp,
    verifyEmailOtp,
    resendOtp,
    resetPasswordWithOtp,
  } = useAuth();

  const [mode, setMode] = useState<AuthMode>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [resetSent, setResetSent] = useState(false);

  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function handleGoogleAuth() {
    if (busy || googleBusy) return;
    setGoogleBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await signInWithGoogle();
      if (!res.ok && !res.cancelled && res.error) {
        setError(res.error);
      }
    } finally {
      setGoogleBusy(false);
    }
  }

  async function handleLogin() {
    if (!email.trim() || !password) {
      setError('Enter your email and password.');
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await signIn(email, password);
      if (!res.ok) {
        if (res.requiresEmailVerification) {
          setMode('verify-otp');
          setNotice('Please enter the 6-digit verification code sent to your email.');
        } else {
          setError(res.error || 'Sign in failed');
        }
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleRegister() {
    if (!name.trim() || !email.trim() || password.length < 8) {
      setError('Enter name, valid email, and a password of at least 8 characters.');
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await signUp(name, email, password);
      if (!res.ok) {
        setError(res.error || 'Could not create account');
        return;
      }
      if (res.requiresEmailVerification) {
        setMode('verify-otp');
        setNotice(`We sent a 6-digit OTP code to ${email.trim().toLowerCase()}.`);
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleVerifyOtp() {
    if (!email.trim() || otp.trim().length < 6) {
      setError('Enter your email and the 6-digit verification code.');
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await verifyEmailOtp(email, otp);
      if (!res.ok) {
        setError(res.error || 'Invalid or expired OTP');
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleResendVerification() {
    if (!email.trim()) {
      setError('Enter your email first.');
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await resendOtp(email, 'email-verification');
      if (res.ok) {
        setNotice(`Sent a fresh 6-digit code to ${email.trim().toLowerCase()}.`);
      } else {
        setError(res.error || 'Failed to resend code');
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleForgotFlow() {
    if (!email.trim()) {
      setError('Enter your account email.');
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      if (!resetSent) {
        const res = await resendOtp(email, 'forget-password');
        if (res.ok) {
          setResetSent(true);
          setNotice(`Sent a password reset OTP to ${email.trim().toLowerCase()}.`);
        } else {
          setError(res.error || 'Could not send reset code');
        }
        return;
      }
      if (otp.trim().length < 6 || newPassword.length < 8) {
        setError('Enter the 6-digit OTP and a new password (8+ chars).');
        return;
      }
      const res = await resetPasswordWithOtp(email, otp, newPassword);
      if (!res.ok) {
        setError(res.error || 'Could not reset password');
        return;
      }
      setResetSent(false);
      setOtp('');
      setNewPassword('');
      setMode('login');
      setNotice('Password reset successful. Sign in with your new password.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.canvas }]}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.scroll}>
          <View style={styles.topRow}>
            <View style={styles.brandBadge}>
              <View style={[styles.iconSquare, { backgroundColor: palette.ctaBg }]}>
                <Ionicons name="sparkles" size={18} color="#FFFFFF" />
              </View>
              <View>
                <Text style={[styles.brandName, { color: palette.ink }]}>
                  AIFeedHQ
                </Text>
                <Text style={[styles.brandSub, { color: palette.inkMuted }]}>
                  Android Control Center
                </Text>
              </View>
            </View>

            <Pressable
              onPress={cycleThemeMode}
              style={[
                styles.themePill,
                { borderColor: palette.border, backgroundColor: palette.surface },
              ]}
            >
              <Ionicons
                name={themeMode === 'dark' ? 'moon' : themeMode === 'light' ? 'sunny' : 'contrast'}
                size={16}
                color={palette.ink}
              />
              <Text style={[styles.themeText, { color: palette.ink }]}>
                {themeMode.toUpperCase()}
              </Text>
            </Pressable>
          </View>

          <View
            style={[
              styles.card,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <Text style={[styles.heading, { color: palette.ink }]}>
              {mode === 'login'
                ? 'Sign in to AIFeedHQ'
                : mode === 'register'
                  ? 'Create your account'
                  : mode === 'verify-otp'
                    ? 'Verify your email'
                    : 'Reset password via OTP'}
            </Text>
            <Text style={[styles.caption, { color: palette.inkMuted }]}>
              Connected to api.aifeedhq.com · Detected timezone: {getDeviceTimeZone()}
            </Text>

            <NoticeBanner message={notice} tone="success" />
            <NoticeBanner message={error} tone="error" />

            {mode === 'login' || mode === 'register' ? (
              <>
                <Pressable
                  disabled={busy || googleBusy}
                  onPress={() => void handleGoogleAuth()}
                  style={({ pressed }) => [
                    styles.googleBtn,
                    {
                      backgroundColor: palette.canvas,
                      borderColor: palette.borderStrong,
                      opacity: googleBusy ? 0.7 : pressed ? 0.85 : 1,
                    },
                  ]}
                >
                  <Ionicons name="logo-google" size={18} color="#4285F4" />
                  <Text style={[styles.googleBtnText, { color: palette.ink }]}>
                    {googleBusy
                      ? 'Connecting to Google...'
                      : mode === 'register'
                        ? 'Sign up with Google'
                        : 'Sign in with Google'}
                  </Text>
                </Pressable>

                <View style={styles.dividerRow}>
                  <View
                    style={[styles.dividerLine, { backgroundColor: palette.border }]}
                  />
                  <Text style={[styles.dividerText, { color: palette.inkMuted }]}>
                    OR USE EMAIL
                  </Text>
                  <View
                    style={[styles.dividerLine, { backgroundColor: palette.border }]}
                  />
                </View>
              </>
            ) : null}

            {mode === 'register' ? (
              <Field
                label="Full Name"
                value={name}
                onChangeText={setName}
                placeholder="Md. Saifur Rahman"
                autoCapitalize="words"
              />
            ) : null}

            <Field
              label="Email Address"
              value={email}
              onChangeText={setEmail}
              placeholder="you@domain.com"
              autoCapitalize="none"
              keyboardType="email-address"
            />

            {mode === 'login' || mode === 'register' ? (
              <Field
                label="Password"
                value={password}
                onChangeText={setPassword}
                placeholder="••••••••"
                secureTextEntry
              />
            ) : null}

            {mode === 'verify-otp' || (mode === 'forgot-otp' && resetSent) ? (
              <Field
                label="6-Digit OTP Code"
                value={otp}
                onChangeText={setOtp}
                placeholder="123456"
                keyboardType="number-pad"
                maxLength={6}
              />
            ) : null}

            {mode === 'forgot-otp' && resetSent ? (
              <Field
                label="New Password (8+ chars)"
                value={newPassword}
                onChangeText={setNewPassword}
                placeholder="Enter new password"
                secureTextEntry
              />
            ) : null}

            {mode === 'login' ? (
              <PrimaryButton title="Sign In" loading={busy} onPress={() => void handleLogin()} />
            ) : mode === 'register' ? (
              <PrimaryButton
                title="Create Account"
                loading={busy}
                onPress={() => void handleRegister()}
              />
            ) : mode === 'verify-otp' ? (
              <>
                <PrimaryButton
                  title="Verify Email & Continue"
                  loading={busy}
                  onPress={() => void handleVerifyOtp()}
                />
                <PrimaryButton
                  title="Resend OTP Code"
                  variant="secondary"
                  disabled={busy}
                  onPress={() => void handleResendVerification()}
                />
              </>
            ) : (
              <PrimaryButton
                title={resetSent ? 'Confirm New Password' : 'Send Reset OTP'}
                loading={busy}
                onPress={() => void handleForgotFlow()}
              />
            )}

            <View style={styles.linksRow}>
              {mode !== 'login' ? (
                <Pressable
                  onPress={() => {
                    setMode('login');
                    setError(null);
                    setNotice(null);
                  }}
                >
                  <Text style={[styles.linkText, { color: palette.accentInk }]}>
                    Back to Sign In
                  </Text>
                </Pressable>
              ) : (
                <>
                  <Pressable
                    onPress={() => {
                      setMode('register');
                      setError(null);
                      setNotice(null);
                    }}
                  >
                    <Text style={[styles.linkText, { color: palette.accentInk }]}>
                      Create Account
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      setMode('forgot-otp');
                      setResetSent(false);
                      setError(null);
                      setNotice(null);
                    }}
                  >
                    <Text style={[styles.linkText, { color: palette.inkSecondary }]}>
                      Forgot Password?
                    </Text>
                  </Pressable>
                </>
              )}
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 18,
    gap: 18,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconSquare: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandName: { fontSize: 18, fontWeight: '700' },
  brandSub: { fontSize: 12 },
  themePill: {
    minHeight: 40,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  themeText: { fontSize: 11.5, fontWeight: '700' },
  card: {
    borderWidth: 1,
    borderRadius: 18,
    padding: 18,
    gap: 14,
  },
  heading: { fontSize: 20, fontWeight: '700' },
  caption: { fontSize: 12.5, lineHeight: 18 },
  googleBtn: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  googleBtnText: { fontSize: 14.5, fontWeight: '600' },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginVertical: 2,
  },
  dividerLine: { flex: 1, height: 1 },
  dividerText: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.7,
  },
  linksRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: 6,
  },
  linkText: { fontSize: 13.5, fontWeight: '600', paddingVertical: 6 },
});
