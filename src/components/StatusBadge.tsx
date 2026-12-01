import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme/tokens';

export function StatusBadge({ status }: { status: string }) {
  const { palette } = useTheme();
  const norm = status.trim();

  const colors =
    norm === 'Published' || norm === 'connected' || norm === 'succeeded' || norm === 'active'
      ? {
          bg: palette.successBg,
          border: palette.successBorder,
          text: palette.successText,
        }
      : norm === 'Failed' || norm === 'token_expired' || norm === 'failed' || norm === 'suspended'
        ? {
            bg: palette.dangerBg,
            border: palette.dangerBorder,
            text: palette.dangerText,
          }
        : norm === 'Scheduled' || norm === 'QUEUED'
          ? {
              bg: palette.infoBg,
              border: palette.infoBorder,
              text: palette.infoText,
            }
          : {
              bg: palette.warnBg,
              border: palette.warnBorder,
              text: palette.warnText,
            };

  return (
    <View
      style={[
        styles.pill,
        { backgroundColor: colors.bg, borderColor: colors.border },
      ]}
    >
      <Text style={[styles.text, { color: colors.text }]} numberOfLines={1}>
        {norm}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
    alignSelf: 'flex-start',
  },
  text: {
    fontSize: 11,
    fontWeight: '600',
    textTransform: 'capitalize',
  },
});
