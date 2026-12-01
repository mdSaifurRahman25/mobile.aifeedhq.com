import React, { useCallback, useEffect, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiV1Request } from '../api/client';
import { InteractionLogItem, WorkspaceConfigItem } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { BrandHeader } from '../components/BrandHeader';
import { NoticeBanner } from '../components/FormPrimitives';
import { useTheme } from '../theme/tokens';
import { formatDateTimeInZone } from '../utils/timezone';

export function InboxScreen() {
  const { palette } = useTheme();
  const { activeTenantId, meData } = useAuth();

  const [workspaces, setWorkspaces] = useState<WorkspaceConfigItem[]>([]);
  const [selectedWsId, setSelectedWsId] = useState('');
  const [items, setItems] = useState<InteractionLogItem[]>([]);
  const [filter, setFilter] = useState<'all' | 'comment' | 'message'>('all');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchInbox = useCallback(async (tenantId: string, wsId?: string) => {
    if (!tenantId) return;
    const wsRes = await apiV1Request<{ workspaces: WorkspaceConfigItem[] }>(
      '/api/v1/workspaces',
      { tenantId },
    );
    const wsList = wsRes.ok && wsRes.data ? wsRes.data.workspaces : [];
    setWorkspaces(wsList);

    const resolvedWs =
      (wsId && wsList.some((w) => w.id === wsId) ? wsId : wsList[0]?.id) || '';
    setSelectedWsId(resolvedWs);

    const logsRes = await apiV1Request<{ logs: InteractionLogItem[] }>(
      `/api/v1/logs/interactions${
        resolvedWs ? `?workspaceId=${encodeURIComponent(resolvedWs)}` : ''
      }`,
      { tenantId },
    );
    if (logsRes.ok && logsRes.data) {
      setItems(logsRes.data.logs);
      setError(null);
    } else {
      setError(logsRes.errorMessage || 'Could not load inbox logs');
    }
  }, []);

  const loadInbox = useCallback(
    async (tenantId: string, wsId?: string) => {
      if (!tenantId) return;
      setLoading(true);
      try {
        await fetchInbox(tenantId, wsId);
      } finally {
        setLoading(false);
      }
    },
    [fetchInbox],
  );

  useEffect(() => {
    let active = true;
    void (async () => {
      if (!active) return;
      await fetchInbox(activeTenantId);
    })();
    return () => {
      active = false;
    };
  }, [activeTenantId, fetchInbox]);

  const userTz = meData?.user?.timezone;
  const filtered =
    filter === 'all' ? items : items.filter((item) => item.type === filter);

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: palette.canvas }]}
      edges={['top']}
    >
      <BrandHeader
        title="Unified Inbox"
        subtitle="AI comment & Messenger DM auto-replies"
      />

      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={loading}
            onRefresh={() => void loadInbox(activeTenantId, selectedWsId)}
            tintColor={palette.accent}
          />
        }
      >
        <NoticeBanner message={error} tone="error" />

        {workspaces.length > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipsRow}
          >
            {workspaces.map((ws) => {
              const active = ws.id === selectedWsId;
              return (
                <Pressable
                  key={ws.id}
                  onPress={() => void loadInbox(activeTenantId, ws.id)}
                  style={[
                    styles.chip,
                    {
                      borderColor: active ? palette.accentBorder : palette.border,
                      backgroundColor: active ? palette.navActive : palette.surface,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.chipText,
                      { color: active ? palette.accentInk : palette.inkSecondary },
                    ]}
                  >
                    {ws.name}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}

        <View style={styles.filterRow}>
          {(['all', 'comment', 'message'] as const).map((kind) => {
            const active = filter === kind;
            return (
              <Pressable
                key={kind}
                onPress={() => setFilter(kind)}
                style={[
                  styles.filterChip,
                  {
                    borderColor: active ? palette.ctaBg : palette.border,
                    backgroundColor: active ? palette.ctaBg : palette.surface,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    { color: active ? '#FFFFFF' : palette.inkSecondary },
                  ]}
                >
                  {kind === 'all'
                    ? `All (${items.length})`
                    : kind === 'comment'
                      ? 'Comments'
                      : 'DMs'}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {filtered.length === 0 ? (
          <View
            style={[
              styles.card,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <Text style={[styles.empty, { color: palette.inkMuted }]}>
              No auto-reply interactions logged yet for this workspace.
            </Text>
          </View>
        ) : (
          filtered.map((item) => (
            <View
              key={item._id}
              style={[
                styles.card,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]}
            >
              <View style={styles.itemHead}>
                <View
                  style={[
                    styles.typeBadge,
                    {
                      backgroundColor: palette.elevated,
                      borderColor: palette.border,
                    },
                  ]}
                >
                  <Text style={[styles.typeText, { color: palette.inkSecondary }]}>
                    {(item.platform || 'facebook').toUpperCase()} · {item.type.toUpperCase()}
                  </Text>
                </View>
                <Text style={[styles.timeText, { color: palette.inkMuted }]}>
                  {formatDateTimeInZone(item.timestamp, userTz)}
                </Text>
              </View>

              <Text style={[styles.senderName, { color: palette.ink }]}>
                {item.senderName || item.senderId}
              </Text>
              <Text style={[styles.userMsg, { color: palette.inkSecondary }]}>
                User: {item.userText}
              </Text>

              <View
                style={[
                  styles.replyBox,
                  { backgroundColor: palette.canvas, borderColor: palette.border },
                ]}
              >
                <Text style={[styles.replyText, { color: palette.ink }]}>
                  AI Reply: {item.aiReplyText}
                </Text>
              </View>
            </View>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: 16, gap: 12 },
  chipsRow: { gap: 8, paddingVertical: 2 },
  chip: {
    minHeight: 40,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 14,
    justifyContent: 'center',
  },
  filterRow: { flexDirection: 'row', gap: 8 },
  filterChip: {
    minHeight: 40,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 14,
    justifyContent: 'center',
  },
  chipText: { fontSize: 12.5, fontWeight: '600' },
  card: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 14,
    gap: 8,
  },
  empty: { fontSize: 13.5 },
  itemHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  typeBadge: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  typeText: { fontSize: 10.5, fontWeight: '700' },
  timeText: { fontSize: 11 },
  senderName: { fontSize: 14.5, fontWeight: '700' },
  userMsg: { fontSize: 13.5, lineHeight: 19 },
  replyBox: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
  },
  replyText: { fontSize: 13.5, lineHeight: 19 },
});
