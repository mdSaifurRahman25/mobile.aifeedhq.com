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
import { AdminDiagnosticsPayload, AdminTenantItem } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { AdminAiControlsCard } from '../components/AdminAiControlsCard';
import { BrandHeader } from '../components/BrandHeader';
import {
  Field,
  NoticeBanner,
  PrimaryButton,
} from '../components/FormPrimitives';
import { StatusBadge } from '../components/StatusBadge';
import { useTheme } from '../theme/tokens';
import { formatDateTimeInZone } from '../utils/timezone';

export function AdminScreen() {
  const { palette } = useTheme();
  const { isSuperAdmin, meData } = useAuth();

  const [search, setSearch] = useState('');
  const [tenants, setTenants] = useState<AdminTenantItem[]>([]);
  const [diagnostics, setDiagnostics] = useState<AdminDiagnosticsPayload | null>(
    null,
  );
  const [loading, setLoading] = useState(false);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fetchTenants = useCallback(async (q?: string) => {
    const qs = q?.trim() ? `?search=${encodeURIComponent(q.trim())}` : '';
    const res = await apiV1Request<{ tenants: AdminTenantItem[] }>(
      `/api/v1/admin/tenants${qs}`,
    );
    if (res.ok && res.data) {
      setTenants(res.data.tenants);
      setError(null);
    } else {
      setError(res.errorMessage || 'Failed to load platform tenants');
    }
  }, []);

  const loadTenants = useCallback(
    async (q?: string) => {
      setLoading(true);
      try {
        await fetchTenants(q);
      } finally {
        setLoading(false);
      }
    },
    [fetchTenants],
  );

  useEffect(() => {
    let active = true;
    void (async () => {
      if (!active) return;
      await fetchTenants();
    })();
    return () => {
      active = false;
    };
  }, [fetchTenants]);

  async function handleInspect(tenantId: string) {
    setError(null);
    const res = await apiV1Request<AdminDiagnosticsPayload>(
      `/api/v1/admin/tenants/${encodeURIComponent(tenantId)}/diagnostics`,
    );
    if (!res.ok || !res.data) {
      setError(res.errorMessage || 'Could not load tenant diagnostics');
      return;
    }
    setDiagnostics(res.data);
  }

  async function handleRetryPost(postLogId: string) {
    setRetryingId(postLogId);
    setNotice(null);
    setError(null);
    try {
      const res = await apiV1Request(
        `/api/v1/admin/posts/${encodeURIComponent(postLogId)}/retry`,
        { method: 'POST' },
      );
      if (!res.ok) {
        setError(res.errorMessage || 'Could not retry job');
        return;
      }
      setNotice('Re-queued failed post job for worker retry.');
      if (diagnostics?.tenant.id) {
        await handleInspect(diagnostics.tenant.id);
      }
    } finally {
      setRetryingId(null);
    }
  }

  async function handleToggleStatus(t: AdminTenantItem) {
    if (!isSuperAdmin) return;
    const next = t.status === 'active' ? 'suspended' : 'active';
    const res = await apiV1Request(
      `/api/v1/admin/tenants/${encodeURIComponent(t.id)}/status`,
      { method: 'PATCH', body: { status: next } },
    );
    if (!res.ok) {
      setError(res.errorMessage || 'Failed to change tenant status');
      return;
    }
    setNotice(`Tenant "${t.name}" set to ${next}.`);
    await loadTenants(search);
  }

  const userTz = meData?.user?.timezone;

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: palette.canvas }]}
      edges={['top']}
    >
      <BrandHeader
        title="Platform Admin"
        subtitle={isSuperAdmin ? 'SUPER_ADMIN Unlimited Access' : 'Operator Console'}
        showBack
      />

      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={loading}
            onRefresh={() => void loadTenants(search)}
            tintColor={palette.accent}
          />
        }
      >
        <NoticeBanner message={notice} tone="success" />
        <NoticeBanner message={error} tone="error" />

        {isSuperAdmin ? <AdminAiControlsCard /> : null}

        <View
          style={[
            styles.panel,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <Field
            label="Search Organizations"
            value={search}
            onChangeText={setSearch}
            placeholder="Name, slug, or billing email..."
            autoCapitalize="none"
          />
          <PrimaryButton
            title="Search Tenants"
            variant="secondary"
            onPress={() => void loadTenants(search)}
          />
        </View>

        {tenants.map((t) => (
          <View
            key={t.id}
            style={[
              styles.panel,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <View style={styles.rowBetween}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.title, { color: palette.ink }]}>{t.name}</Text>
                <Text style={[styles.meta, { color: palette.inkMuted }]}>
                  {t.billingEmail} · {t.workspaceCount} ws · {t.failedJobsCount} failed
                </Text>
              </View>
              <StatusBadge status={t.status} />
            </View>

            <View style={styles.btnRow}>
              <View style={{ flex: 1 }}>
                <PrimaryButton
                  title="Inspect"
                  variant="secondary"
                  onPress={() => void handleInspect(t.id)}
                />
              </View>
              {isSuperAdmin ? (
                <View style={{ flex: 1 }}>
                  <PrimaryButton
                    title={t.status === 'active' ? 'Suspend' : 'Activate'}
                    variant={t.status === 'active' ? 'danger' : 'primary'}
                    onPress={() => void handleToggleStatus(t)}
                  />
                </View>
              ) : null}
            </View>
          </View>
        ))}

        {diagnostics ? (
          <View
            style={[
              styles.panel,
              { backgroundColor: palette.surface, borderColor: palette.accentBorder },
            ]}
          >
            <Text style={[styles.title, { color: palette.ink }]}>
              Diagnostics: {diagnostics.tenant.name}
            </Text>
            <Text style={[styles.meta, { color: palette.inkMuted }]}>
              {diagnostics.workspaces.length} workspaces · {diagnostics.failedJobs.length} failed jobs
            </Text>
            {diagnostics.failedJobs.map((job) => (
              <View
                key={job.id}
                style={[
                  styles.jobCard,
                  { backgroundColor: palette.canvas, borderColor: palette.border },
                ]}
              >
                <Text style={[styles.jobTopic, { color: palette.ink }]} numberOfLines={2}>
                  {job.postType} · {job.topic}
                </Text>
                <Text style={[styles.meta, { color: palette.inkMuted }]}>
                  {formatDateTimeInZone(job.scheduledTime, userTz)}
                </Text>
                <Text style={[styles.errText, { color: palette.dangerText }]}>
                  {job.errorLogs}
                </Text>
                <Pressable
                  onPress={() => void handleRetryPost(job.id)}
                  style={[
                    styles.retryBtn,
                    { borderColor: palette.accentBorder, backgroundColor: palette.navActive },
                  ]}
                >
                  <Text style={[styles.retryText, { color: palette.accentInk }]}>
                    {retryingId === job.id ? 'Retrying...' : 'Retry Post Job'}
                  </Text>
                </Pressable>
              </View>
            ))}
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: 16, gap: 14 },
  panel: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 15,
    gap: 10,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  title: { fontSize: 15, fontWeight: '700' },
  meta: { fontSize: 12 },
  btnRow: { flexDirection: 'row', gap: 10 },
  jobCard: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    gap: 6,
  },
  jobTopic: { fontSize: 13.5, fontWeight: '600' },
  errText: { fontSize: 11.5, lineHeight: 16 },
  retryBtn: {
    minHeight: 38,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    alignSelf: 'flex-start',
    justifyContent: 'center',
  },
  retryText: { fontSize: 12.5, fontWeight: '700' },
});
