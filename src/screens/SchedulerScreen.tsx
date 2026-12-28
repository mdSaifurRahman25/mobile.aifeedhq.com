import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiV1Request } from '../api/client';
import {
  PostLogItem,
  PostType,
  SheetPreviewData,
  SocialChannelItem,
  WorkspaceConfigItem,
} from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { BrandHeader } from '../components/BrandHeader';
import {
  Field,
  NoticeBanner,
  PrimaryButton,
} from '../components/FormPrimitives';
import { PostDetailModal } from '../components/PostDetailModal';
import { StatusBadge } from '../components/StatusBadge';
import { useTheme } from '../theme/tokens';
import { formatDateTimeInZone, resolveDisplayTimeZone } from '../utils/timezone';

const POST_TYPES: PostType[] = [
  'Text',
  'Image',
  'Carousel',
  'Reel',
  'Story',
  'Long_Video',
];
const STATUS_FILTERS = ['ALL', 'QUEUED', 'Scheduled', 'Published', 'Failed'] as const;
const SCHEDULE_PRESETS = [
  { label: 'Now', minutes: 0 },
  { label: '+15m', minutes: 15 },
  { label: '+1h', minutes: 60 },
  { label: '+3h', minutes: 180 },
] as const;

export function SchedulerScreen() {
  const { palette } = useTheme();
  const { activeTenantId, meData } = useAuth();

  const [workspaces, setWorkspaces] = useState<WorkspaceConfigItem[]>([]);
  const [selectedWsId, setSelectedWsId] = useState('');
  const [channels, setChannels] = useState<SocialChannelItem[]>([]);
  const [selectedChannelId, setSelectedChannelId] = useState('');
  const [postLogs, setPostLogs] = useState<PostLogItem[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [sheetPreview, setSheetPreview] = useState<SheetPreviewData | null>(null);

  const [postType, setPostType] = useState<PostType>('Text');
  const [topic, setTopic] = useState('');
  const [caption, setCaption] = useState('');
  const [mediaUrl, setMediaUrl] = useState('');
  const [presetMinutes, setPresetMinutes] = useState<number>(0);

  const [loading, setLoading] = useState(false);
  const submitLockRef = useRef(false);
  const [submitting, setSubmitting] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [loadingSheet, setLoadingSheet] = useState(false);
  const [selectedLog, setSelectedLog] = useState<PostLogItem | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fetchWorkspaceData = useCallback(
    async (tenantId: string, preferredWsId?: string) => {
      if (!tenantId) return;
      const wsRes = await apiV1Request<{ workspaces: WorkspaceConfigItem[] }>(
        '/api/v1/workspaces',
        { tenantId },
      );
      const wsList = wsRes.ok && wsRes.data ? wsRes.data.workspaces : [];
      setWorkspaces(wsList);

      const wsId =
        (preferredWsId && wsList.some((w) => w.id === preferredWsId)
          ? preferredWsId
          : wsList[0]?.id) || '';
      setSelectedWsId(wsId);
      if (!preferredWsId) setSheetPreview(null);

      const [logsRes, chRes] = await Promise.all([
        apiV1Request<{ logs: PostLogItem[] }>(
          `/api/v1/logs/posts${wsId ? `?workspaceId=${encodeURIComponent(wsId)}` : ''}`,
          { tenantId },
        ),
        wsId
          ? apiV1Request<{ channels: SocialChannelItem[] }>(
              `/api/v1/channels?workspaceId=${encodeURIComponent(wsId)}`,
              { tenantId },
            )
          : Promise.resolve({
              ok: true,
              status: 200,
              data: { channels: [] },
              errorMessage: null,
              errorCode: null,
            }),
      ]);

      if (logsRes.ok && logsRes.data) setPostLogs(logsRes.data.logs);
      if (chRes.ok && chRes.data) {
        setChannels(chRes.data.channels);
        setSelectedChannelId((prev) =>
          prev && chRes.data!.channels.some((c) => c.id === prev)
            ? prev
            : chRes.data!.channels[0]?.id || '',
        );
      }
    },
    [],
  );

  const loadWorkspaceData = useCallback(
    async (tenantId: string, preferredWsId?: string) => {
      if (!tenantId) return;
      setLoading(true);
      try {
        await fetchWorkspaceData(tenantId, preferredWsId);
      } finally {
        setLoading(false);
      }
    },
    [fetchWorkspaceData],
  );

  useEffect(() => {
    let active = true;
    void (async () => {
      if (!active) return;
      await fetchWorkspaceData(activeTenantId);
    })();
    return () => {
      active = false;
    };
  }, [activeTenantId, fetchWorkspaceData]);

  async function handleQueuePost() {
    if (!activeTenantId || !selectedWsId || !selectedChannelId) {
      setError('Select a workspace and channel first.');
      return;
    }
    if (!topic.trim()) {
      setError('Enter a post topic.');
      return;
    }
    if (submitLockRef.current) return;
    submitLockRef.current = true;
    setSubmitting(true);
    setNotice(null);
    setError(null);
    try {
      const scheduledIso =
        presetMinutes > 0
          ? new Date(Date.now() + presetMinutes * 60 * 1000).toISOString()
          : undefined;

      const res = await apiV1Request<{ job: PostLogItem }>('/api/v1/posts/schedule', {
        method: 'POST',
        tenantId: activeTenantId,
        body: {
          workspaceId: selectedWsId,
          channelId: selectedChannelId,
          postType,
          topic: topic.trim(),
          caption: caption.trim() || undefined,
          mediaUrl: mediaUrl.trim() || undefined,
          idempotencyKey: `mob-sched-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          scheduledTime: scheduledIso,
        },
      });
      if (!res.ok || !res.data?.job) {
        setError(res.errorMessage || 'Failed to schedule post');
        return;
      }
      setTopic('');
      setCaption('');
      setMediaUrl('');
      setPresetMinutes(0);
      setNotice(`Queued ${res.data.job.postType} post (${res.data.job.postId}).`);
      await loadWorkspaceData(activeTenantId, selectedWsId);
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  }

  function confirmDeletePostLog(log: PostLogItem) {
    Alert.alert(
      'Delete Post?',
      `Remove "${log.topic}" from queue? Unused credits for unrendered queued videos are refunded automatically.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            void (async () => {
              if (!activeTenantId) return;
              setError(null);
              const res = await apiV1Request<{ deleted: boolean; refundedCredits?: number }>(
                `/api/v1/posts/${encodeURIComponent(log._id)}`,
                { method: 'DELETE', tenantId: activeTenantId },
              );
              if (!res.ok) {
                setError(res.errorMessage || 'Could not delete post');
                return;
              }
              setNotice(
                res.data?.refundedCredits
                  ? `Deleted post and refunded ${res.data.refundedCredits} credit(s).`
                  : 'Deleted post from queue.',
              );
              await loadWorkspaceData(activeTenantId, selectedWsId);
            })();
          },
        },
      ],
    );
  }

  function confirmClearAllQueued() {
    if (!selectedWsId) return;
    Alert.alert(
      'Clear All Queued Posts?',
      'Remove all QUEUED posts for this workspace? Published posts stay untouched and unrendered video credits are refunded.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear All',
          style: 'destructive',
          onPress: () => {
            void (async () => {
              if (!activeTenantId) return;
              setError(null);
              const res = await apiV1Request<{ deletedCount: number; refundedCredits: number }>(
                '/api/v1/posts/bulk-delete',
                {
                  method: 'POST',
                  tenantId: activeTenantId,
                  body: { workspaceId: selectedWsId, statusFilter: 'QUEUED' },
                },
              );
              if (!res.ok || !res.data) {
                setError(res.errorMessage || 'Failed to clear queued posts');
                return;
              }
              setNotice(
                res.data.refundedCredits > 0
                  ? `Cleared ${res.data.deletedCount} queued post(s) and refunded ${res.data.refundedCredits} credit(s).`
                  : `Cleared ${res.data.deletedCount} queued post(s).`,
              );
              await loadWorkspaceData(activeTenantId, selectedWsId);
            })();
          },
        },
      ],
    );
  }

  async function handleSyncSheet() {
    if (!activeTenantId || !selectedWsId) return;
    setSyncing(true);
    setNotice(null);
    setError(null);
    try {
      const res = await apiV1Request<{
        processed: number;
        scheduledOrPublished: number;
        failed: number;
      }>('/api/v1/posts/sync', {
        method: 'POST',
        tenantId: activeTenantId,
        body: { workspaceId: selectedWsId },
      });
      if (!res.ok || !res.data) {
        setError(res.errorMessage || 'Sheet sync failed');
        return;
      }
      setNotice(
        `Synced ${res.data.processed} rows (${res.data.scheduledOrPublished} succeeded, ${res.data.failed} failed).`,
      );
      await loadWorkspaceData(activeTenantId, selectedWsId);
    } finally {
      setSyncing(false);
    }
  }

  async function handlePreviewSheet() {
    if (!activeTenantId || !selectedWsId) return;
    setLoadingSheet(true);
    setError(null);
    try {
      const res = await apiV1Request<SheetPreviewData>(
        `/api/v1/sheets/preview?workspaceId=${encodeURIComponent(selectedWsId)}`,
        { tenantId: activeTenantId },
      );
      if (!res.ok || !res.data) {
        setError(res.errorMessage || 'Could not load Google Sheet preview');
        return;
      }
      setSheetPreview(res.data);
    } finally {
      setLoadingSheet(false);
    }
  }

  const userTz = meData?.user?.timezone;
  const filteredLogs =
    statusFilter === 'ALL'
      ? postLogs
      : postLogs.filter((item) => item.status === statusFilter);

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: palette.canvas }]}
      edges={['top']}
    >
      <BrandHeader
        title="Posts & Schedule"
        subtitle={`Schedule zone: ${resolveDisplayTimeZone(userTz)}`}
      />

      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={loading}
            onRefresh={() => void loadWorkspaceData(activeTenantId, selectedWsId)}
            tintColor={palette.accent}
          />
        }
      >
        <NoticeBanner message={notice} tone="success" />
        <NoticeBanner message={error} tone="error" />

        {/* Workspace Picker */}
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
                  onPress={() => void loadWorkspaceData(activeTenantId, ws.id)}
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

        {/* Sheet Actions */}
        <View style={styles.dualBtnRow}>
          <View style={{ flex: 1 }}>
            <PrimaryButton
              title={syncing ? 'Syncing...' : 'Sync Sheet Now'}
              loading={syncing}
              disabled={!selectedWsId}
              onPress={() => void handleSyncSheet()}
            />
          </View>
          <View style={{ flex: 1 }}>
            <PrimaryButton
              title={loadingSheet ? 'Reading...' : 'Preview Sheet'}
              variant="secondary"
              loading={loadingSheet}
              disabled={!selectedWsId}
              onPress={() => void handlePreviewSheet()}
            />
          </View>
        </View>

        {/* Direct In-App Scheduler */}
        <View
          style={[
            styles.panel,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <Text style={[styles.panelTitle, { color: palette.ink }]}>
            Schedule Post Directly
          </Text>

          {channels.length === 0 ? (
            <Text style={[styles.emptyText, { color: palette.inkMuted }]}>
              Connect a channel in the Channels tab first to queue posts directly.
            </Text>
          ) : (
            <>
              <Text style={[styles.label, { color: palette.inkSecondary }]}>
                Target Channel
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipsRow}
              >
                {channels.map((ch) => {
                  const active = ch.id === selectedChannelId;
                  return (
                    <Pressable
                      key={ch.id}
                      onPress={() => setSelectedChannelId(ch.id)}
                      style={[
                        styles.chip,
                        {
                          borderColor: active ? palette.accentBorder : palette.border,
                          backgroundColor: active ? palette.navActive : palette.canvas,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          { color: active ? palette.accentInk : palette.ink },
                        ]}
                      >
                        {ch.platform.toUpperCase()} · {ch.displayName || ch.externalAccountId}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              <Text style={[styles.label, { color: palette.inkSecondary }]}>
                Post Format
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipsRow}
              >
                {POST_TYPES.map((type) => {
                  const active = postType === type;
                  return (
                    <Pressable
                      key={type}
                      onPress={() => setPostType(type)}
                      style={[
                        styles.chip,
                        {
                          borderColor: active ? palette.accentBorder : palette.border,
                          backgroundColor: active ? palette.navActive : palette.canvas,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          { color: active ? palette.accentInk : palette.inkSecondary },
                        ]}
                      >
                        {type}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              <Text style={[styles.label, { color: palette.inkSecondary }]}>
                When to Run
              </Text>
              <View style={styles.presetRow}>
                {SCHEDULE_PRESETS.map((p) => {
                  const active = presetMinutes === p.minutes;
                  return (
                    <Pressable
                      key={p.label}
                      onPress={() => setPresetMinutes(p.minutes)}
                      style={[
                        styles.presetChip,
                        {
                          borderColor: active ? palette.accentBorder : palette.border,
                          backgroundColor: active ? palette.navActive : palette.canvas,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          { color: active ? palette.accentInk : palette.inkSecondary },
                        ]}
                      >
                        {p.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Field
                label="Topic"
                value={topic}
                onChangeText={setTopic}
                placeholder="Product announcement or educational topic..."
              />
              <Field
                label="Media URL (Optional for Image / Video)"
                value={mediaUrl}
                onChangeText={setMediaUrl}
                placeholder="https://cdn.aifeedhq.com/assets/image.png"
                autoCapitalize="none"
              />
              <Field
                label="Caption (Optional — AI generates from AI Brain if blank)"
                value={caption}
                onChangeText={setCaption}
                placeholder="Leave blank to use your workspace AI Brain..."
                multiline
              />

              <PrimaryButton
                title={submitting ? 'Queueing...' : 'Queue Post'}
                loading={submitting}
                onPress={() => void handleQueuePost()}
              />
            </>
          )}
        </View>

        {/* Sheet Preview */}
        {sheetPreview ? (
          <View
            style={[
              styles.panel,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <Text style={[styles.panelTitle, { color: palette.ink }]}>
              {sheetPreview.spreadsheetTitle} ({sheetPreview.sheetTitle})
            </Text>
            <Text style={[styles.label, { color: palette.inkMuted }]}>
              Showing {sheetPreview.rows.length} of {sheetPreview.totalRows} rows · Zone:{' '}
              {sheetPreview.timeZone || 'UTC'}
            </Text>
            {sheetPreview.rows.map((r) => (
              <View
                key={`${r.rowIndex}-${r.postId}`}
                style={[
                  styles.sheetRow,
                  { backgroundColor: palette.canvas, borderColor: palette.border },
                ]}
              >
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={[styles.logTopic, { color: palette.ink }]} numberOfLines={2}>
                    {r.postTopic || r.postId}
                  </Text>
                  <Text style={[styles.logMeta, { color: palette.inkMuted }]}>
                    {r.publishingDate} {r.publishingTime} · {r.postType} · {r.postId}
                  </Text>
                </View>
                <StatusBadge status={r.status} />
              </View>
            ))}
          </View>
        ) : null}

        {/* Post Delivery Logs */}
        <View
          style={[
            styles.panel,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <Text style={[styles.panelTitle, { color: palette.ink }]}>
              Post Delivery Logs ({filteredLogs.length})
            </Text>
            {postLogs.some((l) => l.status === 'QUEUED') && (
              <Pressable
                onPress={confirmClearAllQueued}
                style={{
                  borderRadius: 8,
                  borderWidth: 1,
                  borderColor: palette.dangerBorder,
                  backgroundColor: palette.dangerBg,
                  paddingHorizontal: 10,
                  paddingVertical: 6,
                }}
              >
                <Text style={{ fontSize: 11.5, fontWeight: '700', color: palette.dangerText }}>
                  Clear Queued
                </Text>
              </Pressable>
            )}
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipsRow}
          >
            {STATUS_FILTERS.map((st) => {
              const active = statusFilter === st;
              return (
                <Pressable
                  key={st}
                  onPress={() => setStatusFilter(st)}
                  style={[
                    styles.chip,
                    {
                      borderColor: active ? palette.accentBorder : palette.border,
                      backgroundColor: active ? palette.ctaBg : palette.canvas,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.chipText,
                      { color: active ? '#FFFFFF' : palette.inkSecondary },
                    ]}
                  >
                    {st}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {filteredLogs.length === 0 ? (
            <Text style={[styles.emptyText, { color: palette.inkMuted }]}>
              No posts match this filter yet.
            </Text>
          ) : (
            filteredLogs.map((log) => (
              <Pressable
                key={log._id}
                onPress={() => setSelectedLog(log)}
                style={[
                  styles.sheetRow,
                  { backgroundColor: palette.canvas, borderColor: palette.border },
                ]}
              >
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={[styles.logChannel, { color: palette.accentInk }]}>
                    {log.channelName || log.fbPageId || (log.platform || 'facebook').toUpperCase()} ·{' '}
                    {log.postType}
                  </Text>
                  <Text style={[styles.logTopic, { color: palette.ink }]} numberOfLines={2}>
                    {log.topic}
                  </Text>
                  <Text style={[styles.logMeta, { color: palette.inkMuted }]}>
                    {formatDateTimeInZone(log.scheduledTime, userTz)}
                  </Text>
                  {log.errorLogs ? (
                    <Text style={[styles.errLine, { color: palette.dangerText }]} numberOfLines={2}>
                      {log.errorLogs}
                    </Text>
                  ) : null}
                </View>
                <View style={{ alignItems: 'flex-end', gap: 6 }}>
                  <StatusBadge status={log.status} />
                  {(log.status === 'QUEUED' || log.status === 'Failed') && (
                    <Pressable
                      onPress={(e) => {
                        e.stopPropagation?.();
                        confirmDeletePostLog(log);
                      }}
                      style={{
                        borderRadius: 6,
                        borderWidth: 1,
                        borderColor: palette.dangerBorder,
                        backgroundColor: palette.dangerBg,
                        paddingHorizontal: 8,
                        paddingVertical: 4,
                      }}
                    >
                      <Text style={{ fontSize: 11, fontWeight: '700', color: palette.dangerText }}>
                        Delete
                      </Text>
                    </Pressable>
                  )}
                </View>
              </Pressable>
            ))
          )}
        </View>
      </ScrollView>

      <PostDetailModal
        log={selectedLog}
        timeZone={userTz}
        onClose={() => setSelectedLog(null)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: 16, gap: 14 },
  chipsRow: { gap: 8, paddingVertical: 2 },
  chip: {
    minHeight: 40,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 13,
    justifyContent: 'center',
  },
  chipText: { fontSize: 12.5, fontWeight: '600' },
  dualBtnRow: { flexDirection: 'row', gap: 10 },
  panel: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 15,
    gap: 11,
  },
  panelTitle: { fontSize: 15.5, fontWeight: '700' },
  label: { fontSize: 12.5, fontWeight: '600' },
  emptyText: { fontSize: 13.5 },
  presetRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  presetChip: {
    minHeight: 38,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    justifyContent: 'center',
  },
  sheetRow: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  logChannel: { fontSize: 12, fontWeight: '700' },
  logTopic: { fontSize: 13.5, fontWeight: '600', lineHeight: 19 },
  logMeta: { fontSize: 11.5 },
  errLine: { fontSize: 11.5, lineHeight: 16 },
});
