import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme/tokens';

export function MetricCard({
  label,
  value,
  sublabel,
  accent,
}: {
  label: string;
  value: string | number;
  sublabel?: string;
  accent?: boolean;
}) {
  const { palette } = useTheme();

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: palette.surface,
          borderColor: accent ? palette.accentBorder : palette.border,
        },
      ]}
    >
      <Text style={[styles.label, { color: palette.inkMuted }]} numberOfLines={1}>
        {label}
      </Text>
      <Text
        style={[
          styles.value,
          { color: accent ? palette.accentInk : palette.ink },
        ]}
        numberOfLines={1}
      >
        {value}
      </Text>
      {sublabel ? (
        <Text style={[styles.sub, { color: palette.inkMuted }]} numberOfLines={1}>
          {sublabel}
        </Text>
      ) : null}
    </View>
  );
}

export function QuotaBar({
  label,
  used,
  limit,
  unlimited,
}: {
  label: string;
  used: number;
  limit: number;
  unlimited?: boolean;
}) {
  const { palette } = useTheme();
  const isInf = Boolean(unlimited) || limit >= 999999;
  const pct = isInf ? 100 : limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 100;

  return (
    <View style={styles.quotaWrap}>
      <View style={styles.quotaRow}>
        <Text style={[styles.quotaLabel, { color: palette.inkSecondary }]}>{label}</Text>
        <Text style={[styles.quotaNum, { color: palette.ink }]}>
          {isInf ? `${used} / Unlimited` : `${used} / ${limit}`}
        </Text>
      </View>
      <View
        style={[
          styles.track,
          { backgroundColor: palette.elevated, borderColor: palette.border },
        ]}
      >
        <View
          style={[
            styles.fill,
            {
              width: `${pct}%`,
              backgroundColor:
                !isInf && pct >= 90 ? palette.dangerText : palette.accent,
            },
          ]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    minWidth: '46%',
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    gap: 4,
  },
  label: {
    fontSize: 11,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  value: {
    fontSize: 22,
    fontWeight: '700',
  },
  sub: {
    fontSize: 11.5,
  },
  quotaWrap: {
    gap: 6,
  },
  quotaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  quotaLabel: {
    fontSize: 13,
    fontWeight: '500',
  },
  quotaNum: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  track: {
    height: 8,
    borderRadius: 999,
    borderWidth: 1,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: 999,
  },
});
