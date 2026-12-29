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
import {
  BillingSummaryPayload,
  DashboardMetricsPayload,
  PostLogItem,
  WorkspaceConfigItem,
} from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { BrandHeader } from '../components/BrandHeader';
import { NoticeBanner, PrimaryButton } from '../components/FormPrimitives';
import { MetricCard, QuotaBar } from '../components/MetricCard';
import { PostDetailModal } from '../components/PostDetailModal';
import { StatusBadge } from '../components/StatusBadge';
import { useTheme } from '../theme/tokens';
import { formatDateTimeInZone } from '../utils/timezone';

export function DashboardScreen() {
  const { palette } = useTheme();
  const { activeTenantId, meData, isSuperAdmin } = useAuth();

  const [workspaces, setWorkspaces] = useState<WorkspaceConfigItem[]>([]);
  const [selectedWsId, setSelectedWsId] = useState('');
  const [metrics, setMetrics] = useState<DashboardMetricsPayload | null>(null);
  const [billing, setBilling] = useState<BillingSummaryPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [selectedLog, setSelectedLog] = useState<PostLogItem | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fetchOverview = useCallback(async (tenantId: string, wsId?: string) => {
    if (!tenantId) return;
    const wsQuery = wsId ? `?workspaceId=${encodeURIComponent(wsId)}` : '';
    const [wsRes, metricsRes, billingRes] = await Promise.all([
      apiV1Request<{ workspaces: WorkspaceConfigItem[] }>(
        '/api/v1/workspaces',
        { tenantId },
      ),
      apiV1Request<DashboardMetricsPayload>(`/api/v1/posts/metrics${wsQuery}`, {
        tenantId,
      }),
      apiV1Request<BillingSummaryPayload>('/api/v1/billing/summary', {
        tenantId,
      }),
    ]);

    if (wsRes.ok && wsRes.data) {
      setWorkspaces(wsRes.data.workspaces);
      if (!wsId) {
        setSelectedWsId(wsRes.data.workspaces[0]?.id || '');
      }
    }
    if (metricsRes.ok && metricsRes.data) {
      setMetrics(metricsRes.data);
      setError(null);
    } else if (!metricsRes.ok) {
      setError(metricsRes.errorMessage || 'Could not load dashboard metrics');
    }
    if (billingRes.ok && billingRes.data) {
      setBilling(billingRes.data);
    }
  }, []);

  const loadOverview = useCallback(
    async (tenantId: string, wsId?: string) => {
      if (!tenantId) return;
      setLoading(true);
      try {
        await fetchOverview(tenantId, wsId);
      } finally {
        setLoading(false);
      }
    },
    [fetchOverview],
  );

  useEffect(() => {
    let active = true;
    void (async () => {
      if (!active) return;
      await fetchOverview(activeTenantId);
    })();
    return () => {
      active = false;
    };
  }, [activeTenantId, fetchOverview]);

  async function handleSyncNow() {
    if (!activeTenantId) return;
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
        body: selectedWsId ? { workspaceId: selectedWsId } : {},
      });
      if (!res.ok || !res.data) {
        setError(res.errorMessage || 'Sheet sync failed');
        return;
      }
      setNotice(
        `Synced ${res.data.processed} rows (${res.data.scheduledOrPublished} succeeded, ${res.data.failed} failed).`,
      );
      await loadOverview(activeTenantId, selectedWsId || undefined);
    } finally {
      setSyncing(false);
    }
  }

  const userTz = meData?.user?.timezone;

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: palette.canvas }]}
      edges={['top']}
    >
      <BrandHeader
        title="Overview"
        subtitle={`Timezone: ${userTz || 'Auto'}`}
      />

      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={loading}
            onRefresh={() => void loadOverview(activeTenantId, selectedWsId || undefined)}
            tintColor={palette.accent}
          />
        }
      >
        <NoticeBanner message={notice} tone="success" />
        <NoticeBanner message={error} tone="error" />

        {/* Workspace filter chips */}
        {workspaces.length > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipsRow}
          >
            <Pressable
              onPress={() => {
                setSelectedWsId('');
                void loadOverview(activeTenantId, undefined);
              }}
              style={[
                styles.chip,
                {
                  borderColor: !selectedWsId ? palette.accentBorder : palette.border,
                  backgroundColor: !selectedWsId ? palette.navActive : palette.surface,
                },
              ]}
            >
              <Text
                style={[
                  styles.chipText,
                  { color: !selectedWsId ? palette.accentInk : palette.inkSecondary },
                ]}
              >
                All Workspaces
              </Text>
            </Pressable>
            {workspaces.map((ws) => {
              const active = ws.id === selectedWsId;
              return (
                <Pressable
                  key={ws.id}
                  onPress={() => {
                    setSelectedWsId(ws.id);
                    void loadOverview(activeTenantId, ws.id);
                  }}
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

        <PrimaryButton
          title={syncing ? 'Syncing Posts...' : 'Sync Scheduled Posts'}
          loading={syncing}
          onPress={() => void handleSyncNow()}
        />

        {/* KPI Cards Grid */}
        <View style={styles.kpiGrid}>
          <MetricCard
            label="Published"
            value={metrics?.counts.published ?? 0}
            sublabel={`${metrics?.successRatePercent ?? 0}% success`}
            accent
          />
          <MetricCard
            label="Queued / Sched"
            value={(metrics?.counts.queued ?? 0) + (metrics?.counts.scheduled ?? 0)}
            sublabel={`${metrics?.counts.failed ?? 0} failed`}
          />
          <MetricCard
            label="AI Replies"
            value={metrics?.interactions.total ?? 0}
            sublabel={`${metrics?.interactions.comments ?? 0} comments · ${metrics?.interactions.messages ?? 0} DMs`}
          />
          <MetricCard
            label="Channels"
            value={`${metrics?.channels.connected ?? 0}/${metrics?.channels.total ?? 0}`}
            sublabel={
              metrics?.channels.tokenExpired
                ? `${metrics.channels.tokenExpired} token expired`
                : `${metrics?.workspacesCount ?? 0} workspaces`
            }
          />
        </View>

        {/* Monthly Quota */}
        {billing ? (
          <View
            style={[
              styles.panel,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <View style={styles.panelHead}>
              <Text style={[styles.panelTitle, { color: palette.ink }]}>
                Monthly Quota ({billing.plan.name})
              </Text>
              <Text style={[styles.panelSub, { color: palette.inkMuted }]}>
                {billing.usage.periodKey}
              </Text>
            </View>
            <QuotaBar
              label="Monthly Posts"
              used={billing.usage.postsUsed}
              limit={billing.usage.postLimit}
              unlimited={isSuperAdmin}
            />
            <QuotaBar
              label="Auto Replies"
              used={billing.usage.repliesUsed}
              limit={billing.usage.replyLimit}
              unlimited={isSuperAdmin}
            />
          </View>
        ) : null}

        {/* Upcoming Posts */}
        <View
          style={[
            styles.panel,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <Text style={[styles.panelTitle, { color: palette.ink }]}>
            Upcoming Scheduled Posts
          </Text>
          {!metrics || metrics.upcomingPosts.length === 0 ? (
            <Text style={[styles.emptyText, { color: palette.inkMuted }]}>
              No queued or scheduled posts right now.
            </Text>
          ) : (
            metrics.upcomingPosts.map((post) => (
              <Pressable
                key={post._id}
                onPress={() => setSelectedLog(post)}
                style={[
                  styles.logRow,
                  { backgroundColor: palette.canvas, borderColor: palette.border },
                ]}
              >
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={[styles.logTopic, { color: palette.ink }]} numberOfLines={2}>
                    {post.topic}
                  </Text>
                  <Text style={[styles.logMeta, { color: palette.inkMuted }]} numberOfLines={1}>
                    {(post.platform || 'social').toUpperCase()}
                    {post.channelName ? ` · ${post.channelName}` : ''} · {post.postType} ·{' '}
                    {formatDateTimeInZone(post.scheduledTime, userTz)}
                  </Text>
                </View>
                <StatusBadge status={post.status} />
              </Pressable>
            ))
          )}
        </View>

        {/* Recent Execution Logs */}
        <View
          style={[
            styles.panel,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <Text style={[styles.panelTitle, { color: palette.ink }]}>
            Recent Post Execution Logs (Tap to Inspect)
          </Text>
          {!metrics || metrics.recentPosts.length === 0 ? (
            <Text style={[styles.emptyText, { color: palette.inkMuted }]}>
              No post execution runs recorded yet.
            </Text>
          ) : (
            metrics.recentPosts.map((row) => (
              <Pressable
                key={row._id}
                onPress={() => setSelectedLog(row)}
                style={[
                  styles.logRow,
                  { backgroundColor: palette.canvas, borderColor: palette.border },
                ]}
              >
                <View style={{ flex: 1, gap: 4 }}>
                  <View style={styles.logTopRow}>
                    <Text style={[styles.logChannel, { color: palette.accentInk }]}>
                      {row.channelName || row.fbPageId || (row.platform || 'facebook').toUpperCase()}
                    </Text>
                    <Text style={[styles.logType, { color: palette.inkMuted }]}>
                      {row.postType}
                    </Text>
                  </View>
                  <Text style={[styles.logTopic, { color: palette.ink }]} numberOfLines={2}>
                    {row.topic}
                  </Text>
                  <Text style={[styles.logMeta, { color: palette.inkMuted }]} numberOfLines={1}>
                    {formatDateTimeInZone(row.scheduledTime, userTz)}
                  </Text>
                  {row.errorLogs ? (
                    <Text style={[styles.errPreview, { color: palette.dangerText }]} numberOfLines={2}>
                      {row.errorLogs}
                    </Text>
                  ) : null}
                </View>
                <StatusBadge status={row.status} />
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
    minHeight: 44,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 16,
    justifyContent: 'center',
  },
  chipText: { fontSize: 13, fontWeight: '600' },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  panel: {
    borderWidth: 1,
    borderRadius: 18,
    padding: 16,
    gap: 12,
    elevation: 1,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
  },
  panelHead: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 6,
  },
  panelTitle: { fontSize: 15.5, fontWeight: '700', flexShrink: 1 },
  panelSub: { fontSize: 12 },
  emptyText: { fontSize: 13.5 },
  logRow: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  logTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  logChannel: { fontSize: 12.5, fontWeight: '700' },
  logType: { fontSize: 11.5, fontWeight: '600' },
  logTopic: { fontSize: 13.5, fontWeight: '600', lineHeight: 19 },
  logMeta: { fontSize: 11.5 },
  errPreview: { fontSize: 11.5, lineHeight: 16 },
});
