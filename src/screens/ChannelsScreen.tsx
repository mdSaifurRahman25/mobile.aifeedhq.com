import * as WebBrowser from 'expo-web-browser';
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
  CapabilitiesPayload,
  SocialChannelItem,
  SocialPlatform,
  WorkspaceConfigItem,
} from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { BrandHeader } from '../components/BrandHeader';
import {
  Field,
  NoticeBanner,
  PrimaryButton,
} from '../components/FormPrimitives';
import { StatusBadge } from '../components/StatusBadge';
import { useTheme } from '../theme/tokens';
import {
  formatDateTimeInZone,
  getDeviceTimeZone,
  resolveDisplayTimeZone,
} from '../utils/timezone';

const PLATFORMS: {
  value: SocialPlatform;
  label: string;
  idPlaceholder: string;
}[] = [
  { value: 'facebook', label: 'Facebook', idPlaceholder: '475016125704938' },
  { value: 'instagram', label: 'Instagram', idPlaceholder: '17841400...' },
  { value: 'linkedin', label: 'LinkedIn', idPlaceholder: 'urn:li:organization:...' },
  { value: 'pinterest', label: 'Pinterest', idPlaceholder: '948576123098' },
  { value: 'x', label: 'X', idPlaceholder: '1829304958' },
  { value: 'tiktok', label: 'TikTok', idPlaceholder: 'open_id_...' },
];

export function ChannelsScreen() {
  const { palette } = useTheme();
  const { activeTenantId, isTenantAdmin, meData } = useAuth();

  const [capabilities, setCapabilities] = useState<CapabilitiesPayload | null>(null);
  const [workspaces, setWorkspaces] = useState<WorkspaceConfigItem[]>([]);
  const [selectedWsId, setSelectedWsId] = useState('');
  const [isCreatingWs, setIsCreatingWs] = useState(false);

  const [wsName, setWsName] = useState('');
  const [wsTimezone, setWsTimezone] = useState('');
  const [googleSheetId, setGoogleSheetId] = useState('');
  const [googleDocBrainId, setGoogleDocBrainId] = useState('');

  const [channels, setChannels] = useState<SocialChannelItem[]>([]);
  const [connectPlatform, setConnectPlatform] =
    useState<SocialPlatform>('facebook');
  const [extId, setExtId] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [accessToken, setAccessToken] = useState('');

  const [loading, setLoading] = useState(false);
  const [savingWs, setSavingWs] = useState(false);
  const [refreshingBrain, setRefreshingBrain] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [movingChannelId, setMovingChannelId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const populateWorkspace = useCallback((ws: WorkspaceConfigItem | null) => {
    if (!ws) {
      setIsCreatingWs(true);
      setSelectedWsId('');
      setWsName('');
      setWsTimezone('');
      setGoogleSheetId('');
      setGoogleDocBrainId('');
      return;
    }
    setIsCreatingWs(false);
    setSelectedWsId(ws.id);
    setWsName(ws.name);
    setWsTimezone(ws.timezone || '');
    setGoogleSheetId(ws.googleSheetId);
    setGoogleDocBrainId(ws.googleDocBrainId);
  }, []);

  const loadChannels = useCallback(async (tenantId: string, wsId?: string) => {
    if (!tenantId || !wsId) {
      setChannels([]);
      return;
    }
    const res = await apiV1Request<{ channels: SocialChannelItem[] }>(
      `/api/v1/channels?workspaceId=${encodeURIComponent(wsId)}`,
      { tenantId },
    );
    if (res.ok && res.data) {
      setChannels(res.data.channels);
    }
  }, []);

  const fetchAll = useCallback(
    async (tenantId: string, preferredWsId?: string) => {
      if (!tenantId) return;
      const [wsRes, capRes] = await Promise.all([
        apiV1Request<{ workspaces: WorkspaceConfigItem[] }>(
          '/api/v1/workspaces',
          { tenantId },
        ),
        apiV1Request<CapabilitiesPayload>('/api/v1/capabilities', {
          tenantId,
        }),
      ]);
      if (capRes.ok && capRes.data) setCapabilities(capRes.data);
      if (wsRes.ok && wsRes.data) {
        const list = wsRes.data.workspaces;
        setWorkspaces(list);
        const chosen =
          (preferredWsId && list.find((w) => w.id === preferredWsId)) ||
          list[0] ||
          null;
        populateWorkspace(chosen);
        await loadChannels(tenantId, chosen?.id);
      }
    },
    [populateWorkspace, loadChannels],
  );

  const loadAll = useCallback(
    async (tenantId: string, preferredWsId?: string) => {
      if (!tenantId) return;
      setLoading(true);
      try {
        await fetchAll(tenantId, preferredWsId);
      } finally {
        setLoading(false);
      }
    },
    [fetchAll],
  );

  useEffect(() => {
    let active = true;
    void (async () => {
      if (!active) return;
      await fetchAll(activeTenantId);
    })();
    return () => {
      active = false;
    };
  }, [activeTenantId, fetchAll]);

  async function handleSaveWorkspace() {
    if (!activeTenantId || !isTenantAdmin) return;
    if (!wsName.trim()) {
      setError('Workspace name is required.');
      return;
    }
    setSavingWs(true);
    setNotice(null);
    setError(null);
    try {
      const path = isCreatingWs
        ? '/api/v1/workspaces'
        : `/api/v1/workspaces/${encodeURIComponent(selectedWsId)}`;
      const method = isCreatingWs ? 'POST' : 'PUT';
      const res = await apiV1Request<{ workspace: WorkspaceConfigItem }>(path, {
        method,
        tenantId: activeTenantId,
        body: {
          name: wsName.trim(),
          timezone: wsTimezone.trim(),
          googleSheetId: googleSheetId.trim(),
          googleDocBrainId: googleDocBrainId.trim(),
        },
      });
      if (!res.ok || !res.data?.workspace) {
        setError(res.errorMessage || 'Could not save workspace');
        return;
      }
      setNotice(`Saved workspace "${res.data.workspace.name}".`);
      await loadAll(activeTenantId, res.data.workspace.id);
    } finally {
      setSavingWs(false);
    }
  }

  async function handleRefreshBrain() {
    if (!activeTenantId || !selectedWsId) return;
    setRefreshingBrain(true);
    setNotice(null);
    setError(null);
    try {
      const res = await apiV1Request<{ docId: string }>('/api/v1/brain/refresh', {
        method: 'POST',
        tenantId: activeTenantId,
        body: {
          workspaceId: selectedWsId,
          googleDocBrainId: googleDocBrainId.trim(),
        },
      });
      if (!res.ok) {
        setError(res.errorMessage || 'Failed to refresh AI Brain');
        return;
      }
      setNotice('AI Brain refreshed from Google Doc.');
    } finally {
      setRefreshingBrain(false);
    }
  }

  async function handleStartOAuth(platform: SocialPlatform) {
    if (!activeTenantId || !selectedWsId || !isTenantAdmin) return;
    setError(null);
    const res = await apiV1Request<{ authorizeUrl: string }>(
      `/api/v1/channels/oauth/${platform}?workspaceId=${encodeURIComponent(
        selectedWsId,
      )}`,
      { tenantId: activeTenantId },
    );
    if (!res.ok || !res.data?.authorizeUrl) {
      setError(res.errorMessage || `OAuth unavailable for ${platform}`);
      return;
    }
    await WebBrowser.openBrowserAsync(res.data.authorizeUrl);
    await loadChannels(activeTenantId, selectedWsId);
  }

  async function handleConnectDirect() {
    if (!activeTenantId || !selectedWsId || !isTenantAdmin) return;
    if (!extId.trim() || !accessToken.trim()) {
      setError('Account/Page ID and Access Token are required.');
      return;
    }
    setConnecting(true);
    setNotice(null);
    setError(null);
    try {
      const res = await apiV1Request<{ channel: SocialChannelItem }>(
        `/api/v1/channels/connect/${connectPlatform}`,
        {
          method: 'POST',
          tenantId: activeTenantId,
          body: {
            workspaceId: selectedWsId,
            externalAccountId: extId.trim(),
            displayName: displayName.trim() || undefined,
            accessToken: accessToken.trim(),
            autoPostEnabled: true,
          },
        },
      );
      if (!res.ok || !res.data?.channel) {
        setError(res.errorMessage || 'Could not connect channel');
        return;
      }
      setExtId('');
      setDisplayName('');
      setAccessToken('');
      setNotice(
        `Connected ${res.data.channel.platform} (${res.data.channel.displayName}).`,
      );
      await loadChannels(activeTenantId, selectedWsId);
    } finally {
      setConnecting(false);
    }
  }

  async function handleToggleFlag(
    ch: SocialChannelItem,
    field: 'autoPostEnabled' | 'autoCommentReplyEnabled' | 'autoInboxReplyEnabled',
  ) {
    if (!activeTenantId || !isTenantAdmin) return;
    const res = await apiV1Request<{ channel: SocialChannelItem }>(
      `/api/v1/channels/${encodeURIComponent(ch.id)}`,
      {
        method: 'PATCH',
        tenantId: activeTenantId,
        body: { [field]: !ch[field] },
      },
    );
    if (!res.ok) {
      setError(res.errorMessage || 'Could not toggle channel setting');
      return;
    }
    await loadChannels(activeTenantId, selectedWsId);
  }

  async function handleDisconnect(channelId: string) {
    if (!activeTenantId || !isTenantAdmin) return;
    const res = await apiV1Request(
      `/api/v1/channels/${encodeURIComponent(channelId)}`,
      { method: 'DELETE', tenantId: activeTenantId },
    );
    if (!res.ok) {
      setError(res.errorMessage || 'Could not disconnect channel');
      return;
    }
    setNotice('Channel disconnected.');
    await loadChannels(activeTenantId, selectedWsId);
  }

  async function handleMoveChannel(
    ch: SocialChannelItem,
    targetWorkspace: WorkspaceConfigItem,
  ) {
    if (!activeTenantId || !isTenantAdmin || targetWorkspace.id === ch.workspaceId) {
      return;
    }
    setMovingChannelId(ch.id);
    setNotice(null);
    setError(null);
    try {
      const res = await apiV1Request<{ channel: SocialChannelItem }>(
        `/api/v1/channels/${encodeURIComponent(ch.id)}`,
        {
          method: 'PATCH',
          tenantId: activeTenantId,
          body: { workspaceId: targetWorkspace.id },
        },
      );
      if (!res.ok) {
        setError(res.errorMessage || 'Could not move channel');
        return;
      }
      setNotice(
        `Moved ${ch.displayName || ch.externalAccountId} to "${targetWorkspace.name}".`,
      );
      await loadChannels(activeTenantId, selectedWsId);
    } finally {
      setMovingChannelId(null);
    }
  }

  const userTz = meData?.user?.timezone;
  const activeWorkspace =
    workspaces.find((w) => w.id === selectedWsId) || null;
  const otherWorkspaces = workspaces.filter((w) => w.id !== selectedWsId);

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: palette.canvas }]}
      edges={['top']}
    >
      <BrandHeader
        title="Channels & Workspace"
        subtitle="Google Sheets, AI Brain & 6 Social Platforms"
      />

      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={loading}
            onRefresh={() => void loadAll(activeTenantId, selectedWsId)}
            tintColor={palette.accent}
          />
        }
      >
        <NoticeBanner message={notice} tone="success" />
        <NoticeBanner message={error} tone="error" />

        {capabilities ? (
          <View style={styles.capsRow}>
            {[
              `Text: ${capabilities.textProvider || 'none'}`,
              `Image: ${capabilities.imageProvider || 'none'}`,
              `FFmpeg: ${capabilities.ffmpeg.available ? 'ready' : 'off'}`,
              `Storage: ${capabilities.objectStorage || 'local'}`,
            ].map((item) => (
              <View
                key={item}
                style={[
                  styles.capPill,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}
              >
                <Text style={[styles.capText, { color: palette.inkSecondary }]}>
                  {item}
                </Text>
              </View>
            ))}
          </View>
        ) : null}

        {/* Workspace Settings */}
        <View
          style={[
            styles.panel,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <View style={styles.panelHead}>
            <Text style={[styles.panelTitle, { color: palette.ink }]}>
              Workspace & Google Doc Brain
            </Text>
            {isTenantAdmin ? (
              <Pressable
                onPress={() => {
                  populateWorkspace(null);
                  setChannels([]);
                }}
              >
                <Text style={[styles.linkText, { color: palette.accentInk }]}>
                  + New Workspace
                </Text>
              </Pressable>
            ) : null}
          </View>

          {workspaces.length > 0 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipsRow}
            >
              {workspaces.map((ws) => {
                const active = !isCreatingWs && ws.id === selectedWsId;
                return (
                  <Pressable
                    key={ws.id}
                    onPress={() => {
                      populateWorkspace(ws);
                      void loadChannels(activeTenantId, ws.id);
                    }}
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
                      {ws.name}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          ) : null}

          <Field
            label="Workspace Name"
            value={wsName}
            onChangeText={setWsName}
            editable={isTenantAdmin}
            placeholder="My Brand Workspace"
          />

          <View style={styles.tzRow}>
            <View style={{ flex: 1 }}>
              <Field
                label="Workspace Timezone (Optional — blank = account location)"
                value={wsTimezone}
                onChangeText={setWsTimezone}
                editable={isTenantAdmin}
                placeholder={`Auto (${resolveDisplayTimeZone(userTz)})`}
                autoCapitalize="none"
              />
            </View>
            {isTenantAdmin ? (
              <Pressable
                onPress={() => setWsTimezone(getDeviceTimeZone())}
                style={[
                  styles.detectBtn,
                  { borderColor: palette.border, backgroundColor: palette.elevated },
                ]}
              >
                <Text style={[styles.detectText, { color: palette.ink }]}>
                  Detect
                </Text>
              </Pressable>
            ) : null}
          </View>

          <Field
            label="Google Sheet ID"
            value={googleSheetId}
            onChangeText={setGoogleSheetId}
            editable={isTenantAdmin}
            placeholder="1BxiMVs0XRA5nFMdKv..."
            autoCapitalize="none"
          />
          <Field
            label="Google Doc AI Brain ID"
            value={googleDocBrainId}
            onChangeText={setGoogleDocBrainId}
            editable={isTenantAdmin}
            placeholder="1DocId..."
            autoCapitalize="none"
          />

          <View style={styles.dualRow}>
            {!isCreatingWs && selectedWsId ? (
              <View style={{ flex: 1 }}>
                <PrimaryButton
                  title={refreshingBrain ? 'Refreshing...' : 'Refresh Brain'}
                  variant="secondary"
                  loading={refreshingBrain}
                  onPress={() => void handleRefreshBrain()}
                />
              </View>
            ) : null}
            {isTenantAdmin ? (
              <View style={{ flex: 1 }}>
                <PrimaryButton
                  title={
                    savingWs
                      ? 'Saving...'
                      : isCreatingWs
                        ? 'Create Workspace'
                        : 'Save Workspace'
                  }
                  loading={savingWs}
                  onPress={() => void handleSaveWorkspace()}
                />
              </View>
            ) : null}
          </View>

          {!isCreatingWs && activeWorkspace ? (
            <View
              style={[
                styles.voiceBox,
                { borderColor: palette.border, backgroundColor: palette.canvas },
              ]}
            >
              <Text style={[styles.voiceTitle, { color: palette.ink }]}>
                Workspace Brand Voice
              </Text>
              <Text style={[styles.voiceDesc, { color: palette.inkMuted }]}>
                {activeWorkspace.voiceStatus === 'ready'
                  ? `Trained & active: ${activeWorkspace.voiceName || 'Custom Voice'}. Automatic Reels, Stories, and Long Videos in this workspace use your cloned voice.`
                  : activeWorkspace.voiceStatus === 'failed'
                    ? activeWorkspace.voiceError ||
                      'Voice training needs attention. Re-upload an MP3/WAV sample from Web Settings.'
                    : 'Default voice active. Upload a 10-30s audio sample in Web Settings to clone your workspace voice.'}
              </Text>
            </View>
          ) : null}
        </View>

        {/* Connected SocialChannels */}
        {!isCreatingWs && selectedWsId ? (
          <View
            style={[
              styles.panel,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <Text style={[styles.panelTitle, { color: palette.ink }]}>
              Connected Social Channels
            </Text>

            {isTenantAdmin ? (
              <View style={styles.oauthGrid}>
                {PLATFORMS.map((p) => (
                  <Pressable
                    key={p.value}
                    onPress={() => void handleStartOAuth(p.value)}
                    style={[
                      styles.oauthBtn,
                      { borderColor: palette.border, backgroundColor: palette.canvas },
                    ]}
                  >
                    <Text style={[styles.oauthText, { color: palette.ink }]}>
                      OAuth {p.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
            ) : null}

            {channels.length === 0 ? (
              <Text style={[styles.empty, { color: palette.inkMuted }]}>
                No social channels connected yet for this workspace.
              </Text>
            ) : (
              channels.map((ch) => (
                <View
                  key={ch.id}
                  style={[
                    styles.channelCard,
                    { backgroundColor: palette.canvas, borderColor: palette.border },
                  ]}
                >
                  <View style={styles.channelHead}>
                    <View style={{ flex: 1, gap: 4 }}>
                      <View style={styles.channelTitleRow}>
                        <Text style={[styles.platTag, { color: palette.accentInk }]}>
                          {ch.platform.toUpperCase()}
                        </Text>
                        <StatusBadge status={ch.status} />
                      </View>
                      <Text style={[styles.channelName, { color: palette.ink }]}>
                        {ch.displayName || ch.externalAccountId}
                      </Text>
                      <Text style={[styles.channelMeta, { color: palette.inkMuted }]}>
                        ID: {ch.externalAccountId} · Token: {ch.accessTokenPreview || 'saved'}
                        {ch.tokenExpiresAt
                          ? ` · Expires: ${formatDateTimeInZone(ch.tokenExpiresAt, userTz)}`
                          : ''}
                      </Text>
                    </View>
                    {isTenantAdmin ? (
                      <Pressable
                        onPress={() => void handleDisconnect(ch.id)}
                        style={[
                          styles.delBtn,
                          {
                            borderColor: palette.dangerBorder,
                            backgroundColor: palette.dangerBg,
                          },
                        ]}
                      >
                        <Text style={[styles.delText, { color: palette.dangerText }]}>
                          Remove
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>

                  {ch.status === 'token_expired' ? (
                    <View
                      style={[
                        styles.expiredWarn,
                        {
                          borderColor: palette.dangerBorder,
                          backgroundColor: palette.dangerBg,
                        },
                      ]}
                    >
                      <Text style={[styles.expiredText, { color: palette.dangerText }]}>
                        Token expired — tap &quot;OAuth {ch.platform}&quot; above or paste a fresh token below.
                      </Text>
                    </View>
                  ) : null}

                  <View style={styles.togglesRow}>
                    {(
                      [
                        ['autoPostEnabled', 'Auto-Post'],
                        ['autoCommentReplyEnabled', 'Comments'],
                        ['autoInboxReplyEnabled', 'DMs'],
                      ] as const
                    ).map(([field, label]) => {
                      const on = ch[field];
                      return (
                        <Pressable
                          key={field}
                          disabled={!isTenantAdmin}
                          onPress={() => void handleToggleFlag(ch, field)}
                          style={[
                            styles.toggleBtn,
                            {
                              backgroundColor: on ? palette.ctaBg : palette.elevated,
                              borderColor: on ? palette.ctaBg : palette.border,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.toggleText,
                              { color: on ? '#FFFFFF' : palette.inkMuted },
                            ]}
                          >
                            {label}: {on ? 'ON' : 'OFF'}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  {isTenantAdmin && otherWorkspaces.length > 0 ? (
                    <View
                      style={[
                        styles.moveBox,
                        { borderTopColor: palette.border },
                      ]}
                    >
                      <Text style={[styles.moveLabel, { color: palette.inkMuted }]}>
                        Move to workspace:
                      </Text>
                      <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={styles.chipsRow}
                      >
                        {otherWorkspaces.map((targetWs) => (
                          <Pressable
                            key={targetWs.id}
                            disabled={movingChannelId === ch.id}
                            onPress={() => void handleMoveChannel(ch, targetWs)}
                            style={[
                              styles.chip,
                              {
                                borderColor: palette.border,
                                backgroundColor: palette.elevated,
                                opacity: movingChannelId === ch.id ? 0.6 : 1,
                              },
                            ]}
                          >
                            <Text style={[styles.chipText, { color: palette.ink }]}>
                              {targetWs.name}
                            </Text>
                          </Pressable>
                        ))}
                      </ScrollView>
                    </View>
                  ) : null}
                </View>
              ))
            )}

            {isTenantAdmin ? (
              <View style={[styles.connectBox, { borderTopColor: palette.border }]}>
                <Text style={[styles.subTitle, { color: palette.ink }]}>
                  Connect via Direct Token
                </Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.chipsRow}
                >
                  {PLATFORMS.map((p) => {
                    const active = connectPlatform === p.value;
                    return (
                      <Pressable
                        key={p.value}
                        onPress={() => setConnectPlatform(p.value)}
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
                          {p.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
                <Field
                  label="Page / Account ID"
                  value={extId}
                  onChangeText={setExtId}
                  placeholder={
                    PLATFORMS.find((p) => p.value === connectPlatform)?.idPlaceholder
                  }
                  autoCapitalize="none"
                />
                <Field
                  label="Display Name (Optional)"
                  value={displayName}
                  onChangeText={setDisplayName}
                  placeholder="@TheWealthBlueprint"
                />
                <Field
                  label="Access Token (User Token auto-upgrades to Page Token)"
                  value={accessToken}
                  onChangeText={setAccessToken}
                  placeholder="EAAQ..."
                  secureTextEntry
                  autoCapitalize="none"
                />
                <PrimaryButton
                  title={connecting ? 'Connecting...' : 'Save & Connect Channel'}
                  loading={connecting}
                  onPress={() => void handleConnectDirect()}
                />
              </View>
            ) : null}
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: 16, gap: 14 },
  capsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  capPill: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  capText: { fontSize: 11.5, fontWeight: '600' },
  panel: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 15,
    gap: 12,
  },
  panelHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  panelTitle: { fontSize: 15.5, fontWeight: '700' },
  linkText: { fontSize: 13, fontWeight: '700' },
  chipsRow: { gap: 8, paddingVertical: 2 },
  chip: {
    minHeight: 40,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 13,
    justifyContent: 'center',
  },
  chipText: { fontSize: 12.5, fontWeight: '600' },
  tzRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  detectBtn: {
    minHeight: 46,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 14,
    justifyContent: 'center',
  },
  detectText: { fontSize: 13, fontWeight: '600' },
  dualRow: { flexDirection: 'row', gap: 10 },
  oauthGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  oauthBtn: {
    minHeight: 40,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 11,
    justifyContent: 'center',
  },
  oauthText: { fontSize: 12.5, fontWeight: '600' },
  empty: { fontSize: 13.5 },
  channelCard: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    gap: 10,
  },
  channelHead: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  channelTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  platTag: { fontSize: 11.5, fontWeight: '700' },
  channelName: { fontSize: 15, fontWeight: '700' },
  channelMeta: { fontSize: 11.5 },
  delBtn: {
    minHeight: 38,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    justifyContent: 'center',
  },
  delText: { fontSize: 12, fontWeight: '600' },
  expiredWarn: {
    borderWidth: 1,
    borderRadius: 8,
    padding: 9,
  },
  expiredText: { fontSize: 12, lineHeight: 17, fontWeight: '500' },
  togglesRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  toggleBtn: {
    minHeight: 38,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 11,
    justifyContent: 'center',
  },
  toggleText: { fontSize: 12, fontWeight: '700' },
  connectBox: {
    borderTopWidth: 1,
    paddingTop: 14,
    gap: 11,
  },
  subTitle: { fontSize: 14, fontWeight: '700' },
  voiceBox: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    gap: 4,
  },
  voiceTitle: { fontSize: 13.5, fontWeight: '700' },
  voiceDesc: { fontSize: 12, lineHeight: 17 },
  moveBox: {
    borderTopWidth: 1,
    paddingTop: 10,
    gap: 6,
  },
  moveLabel: { fontSize: 12, fontWeight: '600' },
});
