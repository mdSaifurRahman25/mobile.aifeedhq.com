import { Ionicons } from '@expo/vector-icons';
import {
  AudioModule,
  RecordingPresets,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import { File } from 'expo-file-system';
import * as WebBrowser from 'expo-web-browser';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiV1Request } from '../api/client';
import {
  deleteMobileIdeaBrief,
  launchMobileIdeaBrief,
  listMobileIdeaBriefs,
  listMobileIdeaSessions,
  saveMobileIdeaBrief,
  sendMobileIdeaTurn,
  updateMobileIdeaBrief,
} from '../api/ideas';
import {
  IdeaBrief,
  IdeaChatSession,
  IdeaFormat,
  IdeaSummaryDraft,
  SocialChannelItem,
  WorkspaceConfigItem,
} from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { BrandHeader } from '../components/BrandHeader';
import { NoticeBanner } from '../components/FormPrimitives';
import { useTheme } from '../theme/tokens';

const FORMATS: IdeaFormat[] = ['Reel', 'Carousel', 'Image', 'Text', 'Long_Video'];

async function readAudioUriAsBase64(uri: string): Promise<{ data: string; mimeType: string }> {
  if (Platform.OS === 'web') {
    const res = await fetch(uri);
    const blob = await res.blob();
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Failed to read web audio blob'));
      reader.readAsDataURL(blob);
    });
    return { data: dataUrl, mimeType: blob.type || 'audio/webm' };
  }
  const file = new File(uri);
  const b64 = await file.base64();
  return { data: b64, mimeType: 'audio/m4a' };
}

function FormattedMobileChatText({ text, color }: { text: string; color: string }) {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  return (
    <View style={{ gap: 4 }}>
      {lines.map((rawLine, lineIdx) => {
        const trimmed = rawLine.trim();
        if (!trimmed) return <View key={lineIdx} style={{ height: 4 }} />;
        const normalized = trimmed
          .replace(/^#{1,6}\s+/, '')
          .replace(/^\*\s+/, '• ')
          .replace(/^-\s+/, '• ');
        const segments = normalized.split(/(\*\*[^*\n]+\*\*)/g);
        return (
          <Text key={lineIdx} style={{ fontSize: 13, lineHeight: 19, color }}>
            {segments.map((seg, segIdx) => {
              if (seg.startsWith('**') && seg.endsWith('**') && seg.length > 4) {
                return (
                  <Text key={segIdx} style={{ fontWeight: '700' }}>
                    {seg.slice(2, -2)}
                  </Text>
                );
              }
              return seg.replace(/\*/g, '');
            })}
          </Text>
        );
      })}
    </View>
  );
}

export function IdeaLabScreen() {
  const { palette } = useTheme();
  const { activeTenantId } = useAuth();

  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recorderState = useAudioRecorderState(recorder);

  const [tab, setTab] = useState<'chat' | 'bank'>('chat');
  const [workspaces, setWorkspaces] = useState<WorkspaceConfigItem[]>([]);
  const [channels, setChannels] = useState<SocialChannelItem[]>([]);
  const [workspaceId, setWorkspaceId] = useState('');
  const [creditBalance, setCreditBalance] = useState<number | null>(null);

  const [sessions, setSessions] = useState<IdeaChatSession[]>([]);
  const [activeSession, setActiveSession] = useState<IdeaChatSession | null>(null);
  const [draftEdit, setDraftEdit] = useState<IdeaSummaryDraft | null>(null);
  const [briefs, setBriefs] = useState<IdeaBrief[]>([]);

  const [language, setLanguage] = useState<'mixed' | 'bn' | 'en'>('mixed');
  const [inputText, setInputText] = useState('');
  const [sending, setSending] = useState(false);
  const [savingBrief, setSavingBrief] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // 1-Credit Deep Search Modal
  const [deepSearchModal, setDeepSearchModal] = useState<{
    open: boolean;
    reason: string;
    query: string;
  }>({ open: false, reason: '', query: '' });

  // Edit Saved Brief Modal
  const [editingBrief, setEditingBrief] = useState<IdeaBrief | null>(null);
  const [editPointsText, setEditPointsText] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Instant Create & Queue Modal
  const [launchBrief, setLaunchBrief] = useState<IdeaBrief | null>(null);
  const [launchFormat, setLaunchFormat] = useState<IdeaFormat>('Reel');
  const [launchVisualMode, setLaunchVisualMode] = useState<'hyperframes_motion' | '2d_animation'>(
    'hyperframes_motion',
  );
  const [launchChannels, setLaunchChannels] = useState<string[]>([]);
  const [launching, setLaunching] = useState(false);

  const saveBriefLockRef = useRef(false);
  const launchLockRef = useRef(false);

  const loadData = useCallback(
    async (explicitWsId?: string) => {
      if (!activeTenantId) return;
      const [wsRes, chRes, estRes] = await Promise.all([
        apiV1Request<{ workspaces: WorkspaceConfigItem[] }>('/api/v1/workspaces', {
          tenantId: activeTenantId,
        }),
        apiV1Request<{ channels: SocialChannelItem[] }>('/api/v1/channels', {
          tenantId: activeTenantId,
        }),
        apiV1Request<{ wallet: { totalBalance: number } }>(
          '/api/v1/studio/estimate?postType=Text',
          { tenantId: activeTenantId },
        ),
      ]);

      let ws = explicitWsId || workspaceId;
      if (wsRes.ok && wsRes.data) {
        setWorkspaces(wsRes.data.workspaces);
        if (!ws && wsRes.data.workspaces.length > 0) {
          ws = wsRes.data.workspaces[0].id;
          setWorkspaceId(ws);
        }
      }
      if (chRes.ok && chRes.data) setChannels(chRes.data.channels);
      if (estRes.ok && estRes.data) setCreditBalance(estRes.data.wallet.totalBalance);

      if (ws) {
        const [sessRes, briefRes] = await Promise.all([
          listMobileIdeaSessions(activeTenantId, ws),
          listMobileIdeaBriefs(activeTenantId, ws),
        ]);
        if (sessRes.ok && sessRes.data) setSessions(sessRes.data.sessions);
        if (briefRes.ok && briefRes.data) setBriefs(briefRes.data.briefs);
      }
    },
    [activeTenantId, workspaceId],
  );

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      await Promise.resolve();
      if (!cancelled) await loadData();
    })();
    return () => {
      cancelled = true;
    };
  }, [loadData]);

  async function handleRefresh() {
    setRefreshing(true);
    try {
      await loadData();
    } finally {
      setRefreshing(false);
    }
  }

  async function submitTurn(opts: {
    message?: string;
    audioBase64?: string;
    mimeType?: string;
    approvePaidDeepSearch?: boolean;
    deepSearchQuery?: string;
  }) {
    if (!activeTenantId || !workspaceId) return;
    setSending(true);
    setError(null);
    const res = await sendMobileIdeaTurn(activeTenantId, {
      workspaceId,
      sessionId: activeSession?._id,
      language,
      ...opts,
    });
    setSending(false);

    if (!res.ok || !res.data) {
      setError(res.errorMessage || 'Could not reach Idea Strategist.');
      return;
    }

    const updated = res.data.session;
    setActiveSession(updated);
    setDraftEdit(updated.latestSummaryDraft);
    setCreditBalance(res.data.wallet.totalBalance);
    setSessions((prev) => [updated, ...prev.filter((s) => s._id !== updated._id)]);

    if (res.data.creditsCharged > 0) {
      setNotice(`Deep Google Search verified (-${res.data.creditsCharged} credit).`);
    }

    if (res.data.assistantMessage.deepSearchSuggested) {
      setDeepSearchModal({
        open: true,
        reason: res.data.assistantMessage.deepSearchReason,
        query:
          res.data.assistantMessage.deepSearchQuery ||
          updated.latestSummaryDraft?.topic ||
          '',
      });
    }
  }

  async function toggleRecord() {
    setError(null);
    if (recorderState.isRecording) {
      try {
        await recorder.stop();
        const uri = recorder.uri;
        if (!uri) {
          setError('No audio captured.');
          return;
        }
        const encoded = await readAudioUriAsBase64(uri);
        await submitTurn({
          audioBase64: encoded.data,
          mimeType: encoded.mimeType,
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to process recording.');
      }
      return;
    }

    try {
      const perm = await AudioModule.requestRecordingPermissionsAsync();
      if (!perm.granted) {
        setError('Microphone permission is required to record voice ideas.');
        return;
      }
      await setAudioModeAsync({
        playsInSilentMode: true,
        allowsRecording: true,
      });
      await recorder.prepareToRecordAsync();
      recorder.record();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start microphone recording.');
    }
  }

  async function handleSaveBrief() {
    if (!activeTenantId || !workspaceId || !draftEdit || saveBriefLockRef.current) return;
    saveBriefLockRef.current = true;
    setSavingBrief(true);
    setError(null);
    try {
      const res = await saveMobileIdeaBrief(activeTenantId, {
        workspaceId,
        sessionId: activeSession?._id,
        title: draftEdit.title,
        topic: draftEdit.topic,
        hook: draftEdit.hook,
        keyPoints: draftEdit.keyPoints,
        targetAngle: draftEdit.targetAngle,
        recommendedFormat: draftEdit.recommendedFormat,
        userNotes: draftEdit.notes,
        researchSources: draftEdit.researchSources,
      });

      if (!res.ok || !res.data) {
        setError(res.errorMessage || 'Failed to save summary.');
        return;
      }
      const saved = res.data.brief;
      setBriefs((prev) => [saved, ...prev.filter((b) => b._id !== saved._id)]);
      setActiveSession(null);
      setDraftEdit(null);
      setNotice('Summary saved! Synced to Desktop & Mobile Idea Bank.');
    } finally {
      saveBriefLockRef.current = false;
      setSavingBrief(false);
    }
  }

  async function handleSaveEditedBrief() {
    if (!activeTenantId || !editingBrief) return;
    setSavingEdit(true);
    const res = await updateMobileIdeaBrief(activeTenantId, editingBrief._id, {
      title: editingBrief.title,
      topic: editingBrief.topic,
      hook: editingBrief.hook,
      recommendedFormat: editingBrief.recommendedFormat,
      userNotes: editingBrief.userNotes,
      keyPoints: editPointsText
        .split('\n')
        .map((s) => s.replace(/^[-•\s]+/, '').trim())
        .filter(Boolean),
    });
    setSavingEdit(false);
    if (!res.ok || !res.data) {
      setError(res.errorMessage || 'Failed to update brief.');
      return;
    }
    setBriefs((prev) => prev.map((b) => (b._id === editingBrief._id ? res.data!.brief : b)));
    setEditingBrief(null);
    setNotice('Idea Brief updated.');
  }

  async function handleInstantQueue() {
    if (!activeTenantId || !launchBrief || launchLockRef.current) return;
    if (launchChannels.length === 0) {
      setError('Select at least one connected channel.');
      return;
    }
    launchLockRef.current = true;
    setLaunching(true);
    try {
      const res = await launchMobileIdeaBrief(activeTenantId, launchBrief._id, {
        format: launchFormat,
        channelIds: launchChannels,
        publishNow: true,
        ...(launchFormat === 'Reel' || launchFormat === 'Long_Video'
          ? { visualMode: launchVisualMode }
          : {}),
        idempotencyKey: `mob-idea-launch-${launchBrief._id}-${Date.now()}`,
      });
      if (!res.ok || !res.data) {
        setError(res.errorMessage || 'Failed to queue content.');
        return;
      }
      setBriefs((prev) => prev.map((b) => (b._id === launchBrief._id ? res.data!.brief : b)));
      setLaunchBrief(null);
      setLaunchChannels([]);
      setNotice(
        `Queued ${res.data.queuedCount} ${res.data.postType} job(s)! Credits: ${res.data.creditsCharged}.`,
      );
    } finally {
      launchLockRef.current = false;
      setLaunching(false);
    }
  }

  const wsChannels = channels.filter(
    (c) => (!workspaceId || c.workspaceId === workspaceId) && c.status === 'connected',
  );

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.canvas }]} edges={['top']}>
      <BrandHeader
        title="Idea Lab"
        subtitle={`Wallet: ${creditBalance ?? '—'} Credits · Voice & Content Briefs`}
      />

      {/* Top Mode Switcher */}
      <View style={[styles.tabBar, { borderBottomColor: palette.border }]}>
        <Pressable
          onPress={() => setTab('chat')}
          style={[
            styles.tabBtn,
            tab === 'chat' && { borderBottomColor: palette.accent, borderBottomWidth: 2 },
          ]}
        >
          <Text
            style={[
              styles.tabLabel,
              { color: tab === 'chat' ? palette.accentInk : palette.inkMuted },
            ]}
          >
            Voice Chat
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setTab('bank')}
          style={[
            styles.tabBtn,
            tab === 'bank' && { borderBottomColor: palette.accent, borderBottomWidth: 2 },
          ]}
        >
          <Text
            style={[
              styles.tabLabel,
              { color: tab === 'bank' ? palette.accentInk : palette.inkMuted },
            ]}
          >
            Idea Bank ({briefs.length})
          </Text>
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => void handleRefresh()} />
        }
      >
        <NoticeBanner message={notice} tone="success" />
        <NoticeBanner message={error} tone="error" />

        {/* Workspace Pills */}
        {workspaces.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.pillRow}>
            {workspaces.map((ws) => {
              const active = ws.id === workspaceId;
              return (
                <Pressable
                  key={ws.id}
                  onPress={() => {
                    setWorkspaceId(ws.id);
                    setActiveSession(null);
                    setDraftEdit(null);
                    void loadData(ws.id);
                  }}
                  style={[
                    styles.pill,
                    {
                      backgroundColor: active ? palette.accentSoft : palette.surface,
                      borderColor: active ? palette.accent : palette.border,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: '600',
                      color: active ? palette.accentInk : palette.inkSecondary,
                    }}
                  >
                    {ws.name}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        )}

        {tab === 'chat' ? (
          <View style={styles.section}>
            {/* Recent 14-day synced session bar */}
            <View style={styles.rowBetween}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <Pressable
                  onPress={() => {
                    setActiveSession(null);
                    setDraftEdit(null);
                  }}
                  style={[
                    styles.pill,
                    {
                      backgroundColor: !activeSession ? palette.accentSoft : palette.surface,
                      borderColor: !activeSession ? palette.accent : palette.border,
                    },
                  ]}
                >
                  <Text style={{ fontSize: 12, fontWeight: '600', color: palette.ink }}>
                    + New Chat
                  </Text>
                </Pressable>
                {sessions.slice(0, 6).map((s) => {
                  const sel = activeSession?._id === s._id;
                  return (
                    <Pressable
                      key={s._id}
                      onPress={() => {
                        setActiveSession(s);
                        setDraftEdit(s.latestSummaryDraft);
                      }}
                      style={[
                        styles.pill,
                        {
                          backgroundColor: sel ? palette.accentSoft : palette.surface,
                          borderColor: sel ? palette.accent : palette.border,
                        },
                      ]}
                    >
                      <Text
                        numberOfLines={1}
                        style={{ maxWidth: 130, fontSize: 12, color: palette.inkSecondary }}
                      >
                        {s.title}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>

            {/* Language Selector */}
            <View style={styles.langRow}>
              {(['mixed', 'bn', 'en'] as const).map((lang) => (
                <Pressable
                  key={lang}
                  onPress={() => setLanguage(lang)}
                  style={[
                    styles.langChip,
                    {
                      backgroundColor: language === lang ? palette.accentSoft : palette.surface,
                      borderColor: language === lang ? palette.accent : palette.border,
                    },
                  ]}
                >
                  <Text style={{ fontSize: 11, fontWeight: '600', color: palette.ink }}>
                    {lang === 'mixed' ? 'BN+EN' : lang === 'bn' ? 'বাংলা' : 'EN'}
                  </Text>
                </Pressable>
              ))}
            </View>

            {/* Messages */}
            {!activeSession || activeSession.messages.length === 0 ? (
              <View
                style={[
                  styles.card,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}
              >
                <Text style={[styles.cardTitle, { color: palette.ink }]}>
                  Tap Voice to Discuss Any Idea
                </Text>
                <Text style={[styles.mutedText, { color: palette.inkMuted }]}>
                  Speak naturally in Bengali or English. Verify live facts and launch content briefs straight to Studio.
                </Text>
              </View>
            ) : (
              activeSession.messages.map((m, idx) => (
                <View
                  key={idx}
                  style={[
                    styles.msgBubble,
                    {
                      alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start',
                      backgroundColor: m.role === 'user' ? palette.ctaBg : palette.surface,
                      borderColor: m.role === 'user' ? palette.ctaBg : palette.border,
                    },
                  ]}
                >
                  {m.inputType === 'voice' && (
                    <Text style={{ fontSize: 10, color: '#E0E7FF', marginBottom: 4 }}>
                      VOICE TRANSCRIPT
                    </Text>
                  )}
                  <FormattedMobileChatText
                    text={m.content}
                    color={m.role === 'user' ? palette.ctaFg : palette.ink}
                  />

                  {m.critiquePoints?.length > 0 && (
                    <View
                      style={[
                        styles.subBox,
                        { backgroundColor: palette.warnBg, borderColor: palette.warnBorder },
                      ]}
                    >
                      <Text style={[styles.subBoxTitle, { color: palette.warnText }]}>
                        Reality Check
                      </Text>
                      {m.critiquePoints.map((c, ci) => (
                        <Text key={ci} style={{ fontSize: 12, color: palette.warnText }}>
                          • {c}
                        </Text>
                      ))}
                    </View>
                  )}

                  {m.researchSources?.length > 0 && (
                    <View style={styles.sourcesBox}>
                      <Text style={{ fontSize: 11, fontWeight: '700', color: palette.inkMuted }}>
                        {m.researchTier === 'gemini_deep'
                          ? 'Verified Deep Web Research (1 Credit):'
                          : 'Live News Sources:'}
                      </Text>
                      {m.researchSources.slice(0, 3).map((src, si) => (
                        <Pressable
                          key={si}
                          onPress={() => {
                            if (src.url) void WebBrowser.openBrowserAsync(src.url);
                          }}
                        >
                          <Text
                            numberOfLines={1}
                            style={{ fontSize: 12, color: palette.accentInk, marginTop: 2 }}
                          >
                            ↗ {src.source ? `[${src.source}] ` : ''}
                            {src.title}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  )}

                  {m.deepSearchSuggested && (
                    <Pressable
                      onPress={() =>
                        setDeepSearchModal({
                          open: true,
                          reason: m.deepSearchReason,
                          query: m.deepSearchQuery || activeSession.title,
                        })
                      }
                      style={[styles.deepBtn, { backgroundColor: palette.accent }]}
                    >
                      <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '700' }}>
                        Run Deep Search (1 Credit)
                      </Text>
                    </Pressable>
                  )}
                </View>
              ))
            )}

            {/* Big Voice Recorder + Text Composer */}
            <View
              style={[
                styles.composerCard,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]}
            >
              <View style={styles.composerRow}>
                <Pressable
                  disabled={sending}
                  onPress={() => void toggleRecord()}
                  style={[
                    styles.micBtn,
                    {
                      backgroundColor: recorderState.isRecording ? '#DC2626' : palette.ctaBg,
                    },
                  ]}
                >
                  <Ionicons
                    name={recorderState.isRecording ? 'stop' : 'mic'}
                    size={22}
                    color="#FFFFFF"
                  />
                </Pressable>

                <TextInput
                  value={inputText}
                  onChangeText={setInputText}
                  placeholder={
                    recorderState.isRecording
                      ? `Recording... ${Math.round((recorderState.durationMillis || 0) / 1000)}s`
                      : 'Or type idea / reply...'
                  }
                  placeholderTextColor={palette.inkMuted}
                  style={[
                    styles.textInput,
                    {
                      backgroundColor: palette.canvas,
                      borderColor: palette.border,
                      color: palette.ink,
                    },
                  ]}
                />

                <Pressable
                  disabled={sending || !inputText.trim()}
                  onPress={() => {
                    const txt = inputText.trim();
                    setInputText('');
                    void submitTurn({ message: txt });
                  }}
                  style={[
                    styles.sendBtn,
                    {
                      backgroundColor: palette.accent,
                      opacity: sending || !inputText.trim() ? 0.5 : 1,
                    },
                  ]}
                >
                  {sending ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Ionicons name="send" size={18} color="#FFFFFF" />
                  )}
                </Pressable>
              </View>

              {(inputText.trim().length > 0 || Boolean(activeSession)) && (
                <Pressable
                  disabled={sending}
                  onPress={() =>
                    setDeepSearchModal({
                      open: true,
                      reason: 'Run multi-source live web research for verified facts.',
                      query: inputText.trim() || activeSession?.title || '',
                    })
                  }
                  style={[
                    styles.manualDeepRow,
                    { borderColor: palette.accentBorder, backgroundColor: palette.accentSoft },
                  ]}
                >
                  <Ionicons name="search" size={14} color={palette.accentInk} />
                  <Text style={{ fontSize: 12, fontWeight: '600', color: palette.accentInk }}>
                    Verify with Deep Web Research (1 Credit)
                  </Text>
                </Pressable>
              )}
            </View>

            {/* Live Draft Save Card */}
            {draftEdit && (
              <View
                style={[
                  styles.card,
                  { backgroundColor: palette.surface, borderColor: palette.accentBorder },
                ]}
              >
                <View style={styles.rowBetween}>
                  <Text style={[styles.cardTitle, { color: palette.ink }]}>
                    Summary Ready ({draftEdit.recommendedFormat})
                  </Text>
                  <Pressable
                    disabled={savingBrief}
                    onPress={() => void handleSaveBrief()}
                    style={[styles.smallBtn, { backgroundColor: palette.ctaBg }]}
                  >
                    <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '700' }}>
                      {savingBrief ? 'Saving...' : 'Save to Idea Bank'}
                    </Text>
                  </Pressable>
                </View>
                <Text style={{ fontSize: 14, fontWeight: '700', color: palette.ink, marginTop: 6 }}>
                  {draftEdit.title}
                </Text>
                {draftEdit.hook ? (
                  <Text style={{ fontSize: 12, color: palette.inkSecondary, marginTop: 4 }}>
                    Hook: {draftEdit.hook}
                  </Text>
                ) : null}
              </View>
            )}
          </View>
        ) : (
          <View style={styles.section}>
            {briefs.length === 0 ? (
              <View
                style={[
                  styles.card,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}
              >
                <Text style={[styles.cardTitle, { color: palette.ink }]}>
                  No Saved Ideas Yet
                </Text>
                <Text style={[styles.mutedText, { color: palette.inkMuted }]}>
                  Save a summary from Voice Chat to edit later on Desktop or queue directly here.
                </Text>
              </View>
            ) : (
              briefs.map((brief) => (
                <View
                  key={brief._id}
                  style={[
                    styles.card,
                    { backgroundColor: palette.surface, borderColor: palette.border },
                  ]}
                >
                  <View style={styles.rowBetween}>
                    <View style={[styles.badge, { backgroundColor: palette.accentSoft }]}>
                      <Text style={{ fontSize: 11, fontWeight: '700', color: palette.accentInk }}>
                        {brief.recommendedFormat} · {brief.status}
                      </Text>
                    </View>
                    <View style={{ flexDirection: 'row', gap: 10 }}>
                      <Pressable
                        onPress={() => {
                          setEditingBrief(brief);
                          setEditPointsText(brief.keyPoints.join('\n'));
                        }}
                      >
                        <Ionicons name="create-outline" size={20} color={palette.inkSecondary} />
                      </Pressable>
                      <Pressable
                        onPress={async () => {
                          if (!activeTenantId) return;
                          await deleteMobileIdeaBrief(activeTenantId, brief._id);
                          setBriefs((p) => p.filter((x) => x._id !== brief._id));
                        }}
                      >
                        <Ionicons name="trash-outline" size={20} color={palette.dangerText} />
                      </Pressable>
                    </View>
                  </View>

                  <Text style={{ fontSize: 15, fontWeight: '700', color: palette.ink, marginTop: 6 }}>
                    {brief.title}
                  </Text>
                  {brief.hook ? (
                    <Text style={{ fontSize: 12, color: palette.inkSecondary, marginTop: 4 }}>
                      {brief.hook}
                    </Text>
                  ) : null}

                  <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                    <Pressable
                      onPress={() => {
                        setLaunchBrief(brief);
                        setLaunchFormat(brief.recommendedFormat);
                        setLaunchChannels(wsChannels[0] ? [wsChannels[0].id] : []);
                      }}
                      style={[styles.smallBtn, { backgroundColor: palette.ctaBg }]}
                    >
                      <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '700' }}>
                        Instant Create &amp; Queue
                      </Text>
                    </Pressable>
                  </View>
                </View>
              ))
            )}
          </View>
        )}
      </ScrollView>

      {/* 1-Credit Deep Search Modal */}
      <Modal visible={deepSearchModal.open} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: palette.surface }]}>
            <Text style={[styles.cardTitle, { color: palette.ink }]}>
              Confirm Deep Web Research (1 Credit)
            </Text>
            <Text style={{ fontSize: 12, color: palette.inkSecondary, marginTop: 6 }}>
              {deepSearchModal.reason}
            </Text>
            <TextInput
              value={deepSearchModal.query}
              onChangeText={(q) => setDeepSearchModal((p) => ({ ...p, query: q }))}
              style={[
                styles.modalInput,
                { borderColor: palette.border, color: palette.ink, backgroundColor: palette.canvas },
              ]}
            />
            <Text style={{ fontSize: 11, color: palette.inkMuted, marginTop: 4 }}>
              Uses verified live web search (auto-refunds 1 credit if unavailable).
            </Text>
            <View style={styles.modalActions}>
              <Pressable
                onPress={() => setDeepSearchModal({ open: false, reason: '', query: '' })}
                style={[styles.modalBtn, { borderColor: palette.border, borderWidth: 1 }]}
              >
                <Text style={{ color: palette.inkSecondary, fontWeight: '600' }}>Keep Standard</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  const q = deepSearchModal.query.trim();
                  setDeepSearchModal({ open: false, reason: '', query: '' });
                  if (q) void submitTurn({ approvePaidDeepSearch: true, deepSearchQuery: q });
                }}
                style={[styles.modalBtn, { backgroundColor: palette.ctaBg }]}
              >
                <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>Search (-1 Credit)</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Manual Edit Brief Modal */}
      <Modal visible={Boolean(editingBrief)} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <ScrollView contentContainerStyle={styles.modalScrollWrap}>
            {editingBrief && (
              <View style={[styles.modalCard, { backgroundColor: palette.surface }]}>
                <Text style={[styles.cardTitle, { color: palette.ink }]}>Edit Idea Brief</Text>
                <Text style={[styles.inputLabel, { color: palette.inkSecondary }]}>Title</Text>
                <TextInput
                  value={editingBrief.title}
                  onChangeText={(v) => setEditingBrief((b) => (b ? { ...b, title: v } : b))}
                  style={[styles.modalInput, { borderColor: palette.border, color: palette.ink }]}
                />
                <Text style={[styles.inputLabel, { color: palette.inkSecondary }]}>Hook</Text>
                <TextInput
                  value={editingBrief.hook}
                  onChangeText={(v) => setEditingBrief((b) => (b ? { ...b, hook: v } : b))}
                  style={[styles.modalInput, { borderColor: palette.border, color: palette.ink }]}
                />
                <Text style={[styles.inputLabel, { color: palette.inkSecondary }]}>
                  Key Points (1 per line)
                </Text>
                <TextInput
                  multiline
                  numberOfLines={4}
                  value={editPointsText}
                  onChangeText={setEditPointsText}
                  style={[
                    styles.modalInput,
                    { borderColor: palette.border, color: palette.ink, minHeight: 80 },
                  ]}
                />
                <View style={styles.modalActions}>
                  <Pressable
                    onPress={() => setEditingBrief(null)}
                    style={[styles.modalBtn, { borderColor: palette.border, borderWidth: 1 }]}
                  >
                    <Text style={{ color: palette.inkSecondary }}>Cancel</Text>
                  </Pressable>
                  <Pressable
                    disabled={savingEdit}
                    onPress={() => void handleSaveEditedBrief()}
                    style={[styles.modalBtn, { backgroundColor: palette.ctaBg }]}
                  >
                    <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>
                      {savingEdit ? 'Saving...' : 'Save'}
                    </Text>
                  </Pressable>
                </View>
              </View>
            )}
          </ScrollView>
        </View>
      </Modal>

      {/* Instant Queue Modal */}
      <Modal visible={Boolean(launchBrief)} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          {launchBrief && (
            <View style={[styles.modalCard, { backgroundColor: palette.surface }]}>
              <Text style={[styles.cardTitle, { color: palette.ink }]}>
                Instant Create &amp; Queue
              </Text>
              <Text style={{ fontSize: 12, color: palette.inkMuted, marginTop: 4 }}>
                {launchBrief.title}
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
                {FORMATS.map((fmt) => (
                  <Pressable
                    key={fmt}
                    onPress={() => setLaunchFormat(fmt)}
                    style={[
                      styles.pill,
                      {
                        backgroundColor:
                          launchFormat === fmt ? palette.accentSoft : palette.canvas,
                        borderColor: launchFormat === fmt ? palette.accent : palette.border,
                      },
                    ]}
                  >
                    <Text style={{ fontSize: 12, color: palette.ink }}>{fmt}</Text>
                  </Pressable>
                ))}
              </View>
              {(launchFormat === 'Reel' || launchFormat === 'Long_Video') && (
                <>
                  <Text style={[styles.inputLabel, { color: palette.inkSecondary, marginTop: 10 }]}>
                    Video Style
                  </Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
                    {[
                      { id: 'hyperframes_motion' as const, label: 'Motion Graphics + B-Roll' },
                      { id: '2d_animation' as const, label: '2D Character & Scene Studio' },
                    ].map((opt) => (
                      <Pressable
                        key={opt.id}
                        onPress={() => setLaunchVisualMode(opt.id)}
                        style={[
                          styles.pill,
                          {
                            backgroundColor:
                              launchVisualMode === opt.id ? palette.accentSoft : palette.canvas,
                            borderColor:
                              launchVisualMode === opt.id ? palette.accent : palette.border,
                          },
                        ]}
                      >
                        <Text style={{ fontSize: 12, color: palette.ink }}>{opt.label}</Text>
                      </Pressable>
                    ))}
                  </View>
                </>
              )}
              <Text style={[styles.inputLabel, { color: palette.inkSecondary, marginTop: 10 }]}>
                Channels
              </Text>
              {wsChannels.map((ch) => {
                const selected = launchChannels.includes(ch.id);
                return (
                  <Pressable
                    key={ch.id}
                    onPress={() =>
                      setLaunchChannels((prev) =>
                        selected ? prev.filter((id) => id !== ch.id) : [...prev, ch.id],
                      )
                    }
                    style={[
                      styles.pill,
                      {
                        marginTop: 6,
                        backgroundColor: selected ? palette.accentSoft : palette.canvas,
                        borderColor: selected ? palette.accent : palette.border,
                      },
                    ]}
                  >
                    <Text style={{ fontSize: 12, color: palette.ink }}>
                      {selected ? '✓ ' : ''}
                      {ch.displayName} ({ch.platform})
                    </Text>
                  </Pressable>
                );
              })}
              <View style={styles.modalActions}>
                <Pressable
                  onPress={() => setLaunchBrief(null)}
                  style={[styles.modalBtn, { borderColor: palette.border, borderWidth: 1 }]}
                >
                  <Text style={{ color: palette.inkSecondary }}>Cancel</Text>
                </Pressable>
                <Pressable
                  disabled={launching || wsChannels.length === 0}
                  onPress={() => void handleInstantQueue()}
                  style={[styles.modalBtn, { backgroundColor: palette.ctaBg }]}
                >
                  <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>
                    {launching ? 'Queuing...' : 'Queue Now'}
                  </Text>
                </Pressable>
              </View>
            </View>
          )}
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  tabBar: { flexDirection: 'row', borderBottomWidth: 1 },
  tabBtn: { flex: 1, alignItems: 'center', paddingVertical: 12 },
  tabLabel: { fontSize: 13, fontWeight: '700' },
  scroll: { padding: 14, paddingBottom: 32, gap: 12 },
  pillRow: { marginBottom: 4 },
  pill: {
    minHeight: 40,
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
    marginRight: 8,
  },
  langRow: { flexDirection: 'row', gap: 6, marginTop: 4 },
  langChip: {
    minHeight: 36,
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  section: { gap: 12 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  card: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 16,
    elevation: 1,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
  },
  cardTitle: { fontSize: 15.5, fontWeight: '700' },
  mutedText: { fontSize: 12.5, marginTop: 4, lineHeight: 19 },
  msgBubble: { borderWidth: 1, borderRadius: 16, padding: 13, maxWidth: '92%' },
  subBox: { borderWidth: 1, borderRadius: 10, padding: 8, marginTop: 8, gap: 3 },
  subBoxTitle: { fontSize: 11, fontWeight: '700' },
  sourcesBox: { marginTop: 8, paddingTop: 6, borderTopWidth: 1, borderTopColor: '#E2E8F0' },
  deepBtn: { marginTop: 8, borderRadius: 10, minHeight: 40, justifyContent: 'center', paddingVertical: 8, paddingHorizontal: 14, alignSelf: 'flex-start' },
  composerCard: { borderWidth: 1, borderRadius: 16, padding: 12, gap: 8 },
  composerRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  micBtn: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  textInput: { flex: 1, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, minHeight: 48, fontSize: 14.5 },
  sendBtn: { width: 48, height: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  manualDeepRow: {
    minHeight: 42,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 8,
  },
  smallBtn: {
    minHeight: 42,
    justifyContent: 'center',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  badge: { borderRadius: 8, paddingHorizontal: 9, paddingVertical: 4 },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    padding: 16,
  },
  modalScrollWrap: { flexGrow: 1, justifyContent: 'center' },
  modalCard: { borderRadius: 18, padding: 18 },
  modalInput: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, minHeight: 48, paddingVertical: 10, marginTop: 6, fontSize: 14.5 },
  inputLabel: { fontSize: 12.5, fontWeight: '600', marginTop: 8 },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 14 },
  modalBtn: { minHeight: 44, justifyContent: 'center', borderRadius: 12, paddingHorizontal: 16, paddingVertical: 10 },
});
