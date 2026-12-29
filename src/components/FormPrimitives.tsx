import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
} from 'react-native';
import { useTheme } from '../theme/tokens';

export function NoticeBanner({
  message,
  tone = 'success',
}: {
  message: string | null;
  tone?: 'success' | 'error' | 'warn';
}) {
  const { palette } = useTheme();
  if (!message) return null;

  const colors =
    tone === 'error'
      ? {
          bg: palette.dangerBg,
          border: palette.dangerBorder,
          text: palette.dangerText,
        }
      : tone === 'warn'
        ? {
            bg: palette.warnBg,
            border: palette.warnBorder,
            text: palette.warnText,
          }
        : {
            bg: palette.successBg,
            border: palette.successBorder,
            text: palette.successText,
          };

  return (
    <View
      style={[
        styles.banner,
        { backgroundColor: colors.bg, borderColor: colors.border },
      ]}
    >
      <Text style={[styles.bannerText, { color: colors.text }]}>{message}</Text>
    </View>
  );
}

export function Field({
  label,
  ...inputProps
}: { label: string } & TextInputProps) {
  const { palette } = useTheme();
  return (
    <View style={styles.fieldWrap}>
      <Text style={[styles.fieldLabel, { color: palette.inkSecondary }]}>
        {label}
      </Text>
      <TextInput
        placeholderTextColor={palette.inkMuted}
        {...inputProps}
        style={[
          styles.input,
          inputProps.multiline ? styles.inputMulti : null,
          {
            backgroundColor: palette.canvas,
            borderColor: palette.border,
            color: palette.ink,
          },
          inputProps.style,
        ]}
      />
    </View>
  );
}

export function PrimaryButton({
  title,
  onPress,
  loading,
  disabled,
  variant = 'primary',
}: {
  title: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  variant?: 'primary' | 'secondary' | 'danger';
}) {
  const { palette } = useTheme();
  const isDisabled = Boolean(loading || disabled);

  const bg =
    variant === 'primary'
      ? palette.ctaBg
      : variant === 'danger'
        ? palette.dangerBg
        : palette.elevated;
  const fg =
    variant === 'primary'
      ? palette.ctaFg
      : variant === 'danger'
        ? palette.dangerText
        : palette.ink;
  const borderColor =
    variant === 'primary'
      ? palette.ctaBg
      : variant === 'danger'
        ? palette.dangerBorder
        : palette.border;

  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      style={({ pressed }) => [
        styles.btn,
        {
          backgroundColor: bg,
          borderColor,
          opacity: isDisabled ? 0.55 : pressed ? 0.85 : 1,
        },
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} size="small" />
      ) : (
        <Text style={[styles.btnText, { color: fg }]}>{title}</Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  banner: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  bannerText: {
    fontSize: 13.5,
    lineHeight: 19,
    fontWeight: '500',
  },
  fieldWrap: {
    gap: 6,
  },
  fieldLabel: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    fontSize: 14.5,
  },
  inputMulti: {
    minHeight: 92,
    paddingVertical: 12,
    textAlignVertical: 'top',
  },
  btn: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnText: {
    fontSize: 14.5,
    fontWeight: '600',
  },
});
