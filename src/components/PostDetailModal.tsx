import * as Clipboard from 'expo-clipboard';
import React, { useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PostLogItem } from '../api/types';
import { useTheme } from '../theme/tokens';
import {
  explainMetaTokenErrorInZone,
  formatDateTimeInZone,
} from '../utils/timezone';
import { StatusBadge } from './StatusBadge';

export function PostDetailModal({
  log,
  timeZone,
  showTelemetry = false,
  onClose,
}: {
  log: PostLogItem | null;
  timeZone?: string | null;
  showTelemetry?: boolean;
  onClose: () => void;
}) {
  const { palette } = useTheme();
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  if (!log) return null;

  const pageLabel = log.channelName || log.fbPageId || 'Primary Account';
  const metaTip = log.errorLogs
    ? explainMetaTokenErrorInZone(log.errorLogs, timeZone)
    : null;

  async function handleCopy(key: string, text: string) {
    await Clipboard.setStringAsync(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1600);
  }

  return (
    <Modal
      visible={Boolean(log)}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <SafeAreaView
        style={[styles.safe, { backgroundColor: palette.canvas }]}
        edges={['top', 'bottom']}
      >
        <View
          style={[
            styles.header,
            { borderBottomColor: palette.border, backgroundColor: palette.surface },
          ]}
        >
          <View style={styles.headerMeta}>
            <View style={styles.badgeRow}>
              <View
                style={[
                  styles.platformChip,
                  { backgroundColor: palette.elevated, borderColor: palette.border },
                ]}
              >
                <Text style={[styles.platformText, { color: palette.inkSecondary }]}>
                  {(log.platform || 'facebook').toUpperCase()}
                </Text>
              </View>
              <Text style={[styles.pageName, { color: palette.ink }]} numberOfLines={1}>
                {pageLabel}
              </Text>
              <StatusBadge status={log.status} />
            </View>
            <Text style={[styles.subline, { color: palette.inkMuted }]}>
              {log.postType} · {formatDateTimeInZone(log.scheduledTime, timeZone)} ·{' '}
              {log.postId}
            </Text>
          </View>

          <Pressable
            onPress={onClose}
            style={[
              styles.closeBtn,
              { borderColor: palette.border, backgroundColor: palette.canvas },
            ]}
          >
            <Text style={[styles.closeBtnText, { color: palette.ink }]}>Close</Text>
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.body}>
          {/* Topic */}
          <DetailBlock
            title="Topic"
            value={log.topic}
            copied={copiedKey === 'topic'}
            onCopy={() => void handleCopy('topic', log.topic)}
          />

          {/* Error Details + Meta Local Time Diagnostic */}
          {log.errorLogs ? (
            <View style={styles.blockWrap}>
              <View style={styles.blockHeader}>
                <Text style={[styles.blockTitle, { color: palette.dangerText }]}>
                  Error Details
                </Text>
                <Pressable
                  onPress={() => void handleCopy('error', log.errorLogs || '')}
                  style={styles.copyTap}
                >
                  <Text style={[styles.copyLabel, { color: palette.dangerText }]}>
                    {copiedKey === 'error' ? 'Copied' : 'Copy Error'}
                  </Text>
                </Pressable>
              </View>

              {metaTip ? (
                <View
                  style={[
                    styles.tipBox,
                    { backgroundColor: palette.warnBg, borderColor: palette.warnBorder },
                  ]}
                >
                  <Text style={[styles.tipText, { color: palette.warnText }]}>
                    {metaTip}
                  </Text>
                </View>
              ) : null}

              <View
                style={[
                  styles.valueBox,
                  {
                    backgroundColor: palette.dangerBg,
                    borderColor: palette.dangerBorder,
                  },
                ]}
              >
                <Text style={[styles.monoValue, { color: palette.dangerText }]}>
                  {log.errorLogs}
                </Text>
              </View>
            </View>
          ) : null}

          {/* AI Model & Generation Cost Telemetry (Admin only) */}
          {showTelemetry &&
          (log.usedImageModel ||
            log.usedTextModel ||
            (typeof log.generationCostUsd === 'number' && log.generationCostUsd > 0)) ? (
            <View style={styles.blockWrap}>
              <Text style={[styles.blockTitle, { color: palette.inkMuted }]}>
                AI Model &amp; Cost Telemetry
              </Text>
              <View
                style={[
                  styles.valueBox,
                  styles.telemetryGrid,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}
              >
                {log.usedTextModel ? (
                  <View style={styles.telemetryCell}>
                    <Text style={[styles.telemetryLabel, { color: palette.inkMuted }]}>
                      TEXT LLM
                    </Text>
                    <Text style={[styles.monoValue, { color: palette.ink }]}>
                      {log.usedTextModel}
                    </Text>
                  </View>
                ) : null}
                {log.usedImageModel ? (
                  <View style={styles.telemetryCell}>
                    <Text style={[styles.telemetryLabel, { color: palette.inkMuted }]}>
                      IMAGE / REEL MODEL
                    </Text>
                    <Text style={[styles.monoValue, { color: palette.ink }]}>
                      {log.usedImageModel}
                    </Text>
                  </View>
                ) : null}
                {typeof log.generationCostUsd === 'number' && log.generationCostUsd > 0 ? (
                  <View style={styles.telemetryCell}>
                    <Text style={[styles.telemetryLabel, { color: palette.inkMuted }]}>
                      GENERATION COST
                    </Text>
                    <View style={styles.costRow}>
                      <Text style={[styles.monoValue, { color: palette.accentInk }]}>
                        ${log.generationCostUsd.toFixed(4)} USD
                      </Text>
                      <Text
                        style={[
                          styles.costSourceTag,
                          {
                            color: log.costIsEstimated
                              ? palette.inkSecondary
                              : palette.successText,
                          },
                        ]}
                      >
                        {log.costIsEstimated ? '(Est.)' : '(Actual)'}
                      </Text>
                    </View>
                  </View>
                ) : null}
              </View>
            </View>
          ) : null}

          {/* Remote Post ID */}
          {log.fbPostId ? (
            <DetailBlock
              title="Remote Post ID"
              value={log.fbPostId}
              mono
              copied={copiedKey === 'fbPostId'}
              onCopy={() => void handleCopy('fbPostId', log.fbPostId || '')}
            />
          ) : null}

          {/* Generated Caption */}
          {log.generatedContent ? (
            <DetailBlock
              title="Generated Caption / Content"
              value={log.generatedContent}
              copied={copiedKey === 'caption'}
              onCopy={() => void handleCopy('caption', log.generatedContent || '')}
            />
          ) : null}

          {/* Media URL */}
          {log.mediaUrl ? (
            <DetailBlock
              title="Media URL"
              value={log.mediaUrl}
              mono
              copied={copiedKey === 'media'}
              onCopy={() => void handleCopy('media', log.mediaUrl || '')}
            />
          ) : null}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

function DetailBlock({
  title,
  value,
  mono,
  copied,
  onCopy,
}: {
  title: string;
  value: string;
  mono?: boolean;
  copied: boolean;
  onCopy: () => void;
}) {
  const { palette } = useTheme();
  return (
    <View style={styles.blockWrap}>
      <View style={styles.blockHeader}>
        <Text style={[styles.blockTitle, { color: palette.inkMuted }]}>{title}</Text>
        <Pressable onPress={onCopy} style={styles.copyTap}>
          <Text style={[styles.copyLabel, { color: palette.accentInk }]}>
            {copied ? 'Copied' : 'Copy'}
          </Text>
        </Pressable>
      </View>
      <View
        style={[
          styles.valueBox,
          { backgroundColor: palette.surface, borderColor: palette.border },
        ]}
      >
        <Text
          selectable
          style={[
            mono ? styles.monoValue : styles.textValue,
            { color: palette.ink },
          ]}
        >
          {value}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  headerMeta: {
    flex: 1,
    gap: 6,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  platformChip: {
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  platformText: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  pageName: {
    fontSize: 15,
    fontWeight: '700',
    flexShrink: 1,
  },
  subline: {
    fontSize: 11.5,
  },
  closeBtn: {
    minHeight: 44,
    minWidth: 68,
    borderWidth: 1,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  closeBtnText: {
    fontSize: 13.5,
    fontWeight: '600',
  },
  body: {
    padding: 16,
    gap: 16,
  },
  blockWrap: {
    gap: 6,
  },
  blockHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  blockTitle: {
    fontSize: 11.5,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  copyTap: {
    minHeight: 32,
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  copyLabel: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  tipBox: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
  },
  tipText: {
    fontSize: 12.5,
    lineHeight: 18,
  },
  valueBox: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 13,
  },
  textValue: {
    fontSize: 14,
    lineHeight: 21,
  },
  monoValue: {
    fontSize: 12.5,
    lineHeight: 19,
    fontFamily: 'monospace',
  },
  telemetryGrid: {
    gap: 10,
  },
  telemetryCell: {
    gap: 2,
  },
  telemetryLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  costRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  costSourceTag: {
    fontSize: 11.5,
    fontWeight: '600',
  },
});
