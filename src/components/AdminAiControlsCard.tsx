import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { apiV1Request } from '../api/client';
import {
  AdminCostSummaryPayload,
  AdminImageModelItem,
  AdminTextModelItem,
  AdminTtsProvider,
  AiPlatformSettingsPayload,
  ImagePresetItem,
  TtsVoicePresetItem,
} from '../api/types';
import { useTheme } from '../theme/tokens';
import { Field, NoticeBanner, PrimaryButton } from './FormPrimitives';

function formatUsd(val: number): string {
  if (!Number.isFinite(val) || val <= 0) return '$0.0000';
  return `$${val.toFixed(4)}`;
}

/**
 * Super Admin AI Control Center for mobile:
 * - 5-Package 1-Click Runware Image/Reel Switcher
 * - 30-Day API Generation Cost Report
 * - Bangladeshi Voiceover Switcher (Edge-TTS + Fish Audio + ElevenLabs) + Voice Test
 * - Bengali / English Overlay & Reel Fonts
 */
export function AdminAiControlsCard() {
  const { palette } = useTheme();

  const [source, setSource] = useState<'database' | 'defaults'>('defaults');
  const [imageModels, setImageModels] = useState<AdminImageModelItem[]>([]);
  const [textModels, setTextModels] = useState<AdminTextModelItem[]>([]);
  const [imagePresets, setImagePresets] = useState<ImagePresetItem[]>([]);
  const [ttsPresets, setTtsPresets] = useState<TtsVoicePresetItem[]>([]);

  const [bengaliFont, setBengaliFont] = useState('Hind Siliguri');
  const [englishFont, setEnglishFont] = useState('');

  const [ttsProvider, setTtsProvider] = useState<AdminTtsProvider>('edge-tts');
  const [ttsEdgeVoice, setTtsEdgeVoice] = useState('bn-BD-PradeepNeural');
  const [ttsFishAudioVoiceId, setTtsFishAudioVoiceId] = useState('');
  const [ttsFishAudioModel, setTtsFishAudioModel] = useState('s2.1-pro');
  const [ttsElevenLabsVoiceId, setTtsElevenLabsVoiceId] = useState('');
  const [ttsElevenLabsModelId, setTtsElevenLabsModelId] = useState('eleven_v3');
  const [fishConfigured, setFishConfigured] = useState(false);
  const [elevenConfigured, setElevenConfigured] = useState(false);

  const [costs, setCosts] = useState<AdminCostSummaryPayload['costs'] | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [testingVoice, setTestingVoice] = useState(false);
  const [testResultMsg, setTestResultMsg] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const applySettings = useCallback((s: AiPlatformSettingsPayload['settings']) => {
    setSource(s.source);
    setImageModels(s.imageModels || []);
    setTextModels(s.textModels || []);
    setImagePresets(s.imagePresets || []);
    setTtsPresets(s.ttsPresets || []);
    setBengaliFont(s.bengaliOverlayFont || 'Hind Siliguri');
    setEnglishFont(s.englishOverlayFont || '');
    setTtsProvider(s.ttsProvider || 'edge-tts');
    setTtsEdgeVoice(s.ttsEdgeVoice || 'bn-BD-PradeepNeural');
    setTtsFishAudioVoiceId(s.ttsFishAudioVoiceId || '');
    setTtsFishAudioModel(s.ttsFishAudioModel || 's2.1-pro');
    setTtsElevenLabsVoiceId(s.ttsElevenLabsVoiceId || '');
    setTtsElevenLabsModelId(s.ttsElevenLabsModelId || 'eleven_v3');
    setFishConfigured(Boolean(s.fishAudioApiKeyConfigured));
    setElevenConfigured(Boolean(s.elevenLabsApiKeyConfigured));
  }, []);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const [settingsRes, costsRes] = await Promise.all([
          apiV1Request<AiPlatformSettingsPayload>('/api/v1/admin/settings/ai'),
          apiV1Request<AdminCostSummaryPayload>('/api/v1/admin/costs/summary?days=30'),
        ]);
        if (!active) return;
        if (!settingsRes.ok || !settingsRes.data?.settings) {
          setError(settingsRes.errorMessage || 'Failed to load AI platform settings');
          return;
        }
        applySettings(settingsRes.data.settings);
        if (costsRes.ok && costsRes.data?.costs) {
          setCosts(costsRes.data.costs);
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [applySettings]);

  function buildPayload(overrides?: {
    imageModels?: AdminImageModelItem[];
    ttsProvider?: AdminTtsProvider;
    ttsEdgeVoice?: string;
  }) {
    return {
      imageModels: overrides?.imageModels ?? imageModels,
      textModels,
      bengaliOverlayFont: bengaliFont.trim() || 'Hind Siliguri',
      englishOverlayFont: englishFont.trim(),
      ttsProvider: overrides?.ttsProvider ?? ttsProvider,
      ttsEdgeVoice: (overrides?.ttsEdgeVoice ?? ttsEdgeVoice).trim() || 'bn-BD-PradeepNeural',
      ttsFishAudioVoiceId: ttsFishAudioVoiceId.trim(),
      ttsFishAudioModel: ttsFishAudioModel.trim() || 's2.1-pro',
      ttsElevenLabsVoiceId: ttsElevenLabsVoiceId.trim(),
      ttsElevenLabsModelId: ttsElevenLabsModelId.trim() || 'eleven_v3',
    };
  }

  async function refreshCosts() {
    const res = await apiV1Request<AdminCostSummaryPayload>(
      '/api/v1/admin/costs/summary?days=30',
    );
    if (res.ok && res.data?.costs) {
      setCosts(res.data.costs);
    }
  }

  async function handleQuickImagePreset(preset: ImagePresetItem) {
    setBusyId(preset.id);
    setNotice(null);
    setError(null);
    try {
      const rest = imageModels.filter((m) => m.id !== preset.id);
      const nextList: AdminImageModelItem[] = [
        {
          id: preset.id,
          label: preset.label,
          ...(typeof preset.steps === 'number' ? { steps: preset.steps } : {}),
          ...(typeof preset.cfgScale === 'number' ? { cfgScale: preset.cfgScale } : {}),
          estimatedCostPerImageUsd: preset.estimatedCostPerImageUsd,
          enabled: true,
        },
        ...rest,
      ];
      const res = await apiV1Request<AiPlatformSettingsPayload>('/api/v1/admin/settings/ai', {
        method: 'PUT',
        body: buildPayload({ imageModels: nextList }),
      });
      if (!res.ok || !res.data?.settings) {
        setError(res.errorMessage || 'Failed to switch primary model');
        return;
      }
      applySettings(res.data.settings);
      setNotice(
        `Switched #1 Primary model to ${preset.label} (~$${preset.estimatedCostPerImageUsd}/img).`,
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleQuickVoicePreset(preset: TtsVoicePresetItem) {
    setBusyId(preset.id);
    setNotice(null);
    setError(null);
    try {
      const nextEdgeVoice =
        preset.provider === 'edge-tts' ? preset.id : ttsEdgeVoice || 'bn-BD-PradeepNeural';
      const res = await apiV1Request<AiPlatformSettingsPayload>('/api/v1/admin/settings/ai', {
        method: 'PUT',
        body: buildPayload({ ttsProvider: preset.provider, ttsEdgeVoice: nextEdgeVoice }),
      });
      if (!res.ok || !res.data?.settings) {
        setError(res.errorMessage || 'Failed to switch voiceover preset');
        return;
      }
      applySettings(res.data.settings);
      setNotice(`Voiceover mode switched to "${preset.label}".`);
    } finally {
      setBusyId(null);
    }
  }

  async function handleSaveSettings() {
    setSaving(true);
    setNotice(null);
    setError(null);
    try {
      const res = await apiV1Request<AiPlatformSettingsPayload>('/api/v1/admin/settings/ai', {
        method: 'PUT',
        body: buildPayload(),
      });
      if (!res.ok || !res.data?.settings) {
        setError(res.errorMessage || 'Could not save AI settings');
        return;
      }
      applySettings(res.data.settings);
      setNotice('AI models, voiceover, and fonts saved across backend & workers.');
    } finally {
      setSaving(false);
    }
  }

  async function handleTestVoiceSynth() {
    setTestingVoice(true);
    setTestResultMsg(null);
    setError(null);
    try {
      const res = await apiV1Request<{
        provider: AdminTtsProvider;
        voice: string;
        usedFallback: boolean;
        audioDataUrl: string;
      }>('/api/v1/admin/tts/test', {
        method: 'POST',
        body: {
          text: 'আসসালামু আলাইকুম, দ্য ওয়েলথ ব্লুপ্রিন্ট থেকে স্মার্ট ফাইন্যান্স টিপসে স্বাগতম।',
          ttsProvider,
          ttsEdgeVoice: ttsEdgeVoice.trim() || 'bn-BD-PradeepNeural',
          ttsFishAudioVoiceId: ttsFishAudioVoiceId.trim(),
          ttsFishAudioModel: ttsFishAudioModel.trim() || 's2.1-pro',
          ttsElevenLabsVoiceId: ttsElevenLabsVoiceId.trim(),
          ttsElevenLabsModelId: ttsElevenLabsModelId.trim() || 'eleven_v3',
        },
      });
      if (!res.ok || !res.data?.audioDataUrl) {
        setError(res.errorMessage || 'Voice synthesis test failed');
        return;
      }
      setTestResultMsg(
        `Verified audio generated via ${res.data.provider} (${res.data.voice})${res.data.usedFallback ? ' · API key missing so Edge-TTS fallback used' : ''}.`,
      );
    } finally {
      setTestingVoice(false);
    }
  }

  const activePrimaryImgId = imageModels.find((m) => m.enabled)?.id || '';

  return (
    <View
      style={[
        styles.panel,
        { backgroundColor: palette.surface, borderColor: palette.accentBorder },
      ]}
    >
      <View style={styles.rowBetween}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.kicker, { color: palette.accentInk }]}>
            SUPER ADMIN · AI MODELS, COST &amp; VOICE
          </Text>
          <Text style={[styles.heading, { color: palette.ink }]}>
            5-Tier Switcher &amp; Voice Control
          </Text>
        </View>
        <Text
          style={[
            styles.sourcePill,
            {
              color: palette.inkSecondary,
              borderColor: palette.border,
              backgroundColor: palette.canvas,
            },
          ]}
        >
          {source}
        </Text>
      </View>

      <NoticeBanner message={notice} tone="success" />
      <NoticeBanner message={testResultMsg} tone="success" />
      <NoticeBanner message={error} tone="error" />

      {loading ? (
        <View style={styles.loadingRow}>
          <ActivityIndicator size="small" color={palette.accent} />
          <Text style={[styles.meta, { color: palette.inkMuted }]}>
            Loading AI models, 30d costs &amp; TTS voice config...
          </Text>
        </View>
      ) : (
        <View style={styles.stack}>
          {/* 30-Day API Generation Cost Summary */}
          {costs ? (
            <View
              style={[
                styles.subCard,
                { backgroundColor: palette.canvas, borderColor: palette.border },
              ]}
            >
              <View style={styles.rowBetween}>
                <Text style={[styles.subHeading, { color: palette.ink }]}>
                  API Cost Report ({costs.windowDays}d)
                </Text>
                <Pressable
                  onPress={() => void refreshCosts()}
                  style={[
                    styles.miniBtn,
                    { borderColor: palette.border, backgroundColor: palette.elevated },
                  ]}
                >
                  <Text style={[styles.miniBtnText, { color: palette.ink }]}>
                    Refresh
                  </Text>
                </Pressable>
              </View>

              <View style={styles.kpiRow}>
                <View
                  style={[
                    styles.kpiCell,
                    { backgroundColor: palette.surface, borderColor: palette.border },
                  ]}
                >
                  <Text style={[styles.kpiLabel, { color: palette.inkMuted }]}>
                    TOTAL SPEND
                  </Text>
                  <Text style={[styles.kpiVal, { color: palette.ink }]}>
                    {formatUsd(costs.overall.totalSpendUsd)}
                  </Text>
                </View>
                <View
                  style={[
                    styles.kpiCell,
                    { backgroundColor: palette.surface, borderColor: palette.border },
                  ]}
                >
                  <Text style={[styles.kpiLabel, { color: palette.inkMuted }]}>
                    AVG / IMAGE
                  </Text>
                  <Text style={[styles.kpiVal, { color: palette.accentInk }]}>
                    {formatUsd(costs.overall.imageAvgCostUsd)}
                  </Text>
                </View>
                <View
                  style={[
                    styles.kpiCell,
                    { backgroundColor: palette.surface, borderColor: palette.border },
                  ]}
                >
                  <Text style={[styles.kpiLabel, { color: palette.inkMuted }]}>
                    AVG / REEL
                  </Text>
                  <Text style={[styles.kpiVal, { color: palette.successText }]}>
                    {formatUsd(costs.overall.videoReelsAvgCostUsd)}
                  </Text>
                </View>
              </View>
            </View>
          ) : null}

          {/* 5-Package 1-Click Runware Model Switcher */}
          {imagePresets.length > 0 ? (
            <View style={styles.stackSm}>
              <Text style={[styles.subHeading, { color: palette.ink }]}>
                Runware Quality &amp; Cost Packages
              </Text>
              {imagePresets.map((preset) => {
                const isActive = activePrimaryImgId === preset.id;
                const isBusy = busyId === preset.id;
                return (
                  <View
                    key={preset.id}
                    style={[
                      styles.presetCard,
                      {
                        backgroundColor: isActive ? palette.navActive : palette.canvas,
                        borderColor: isActive ? palette.accentBorder : palette.border,
                      },
                    ]}
                  >
                    <View style={styles.rowBetween}>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.presetTitle, { color: palette.ink }]}>
                          {preset.label}
                        </Text>
                        <Text style={[styles.monoSmall, { color: palette.inkMuted }]}>
                          {preset.id} · {preset.tier}
                        </Text>
                      </View>
                      <Pressable
                        disabled={isActive || Boolean(busyId)}
                        onPress={() => void handleQuickImagePreset(preset)}
                        style={[
                          styles.miniBtn,
                          {
                            backgroundColor: isActive ? palette.successBg : palette.ctaBg,
                            borderColor: isActive ? palette.successBorder : palette.ctaBg,
                            opacity: busyId && !isBusy ? 0.5 : 1,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.miniBtnText,
                            { color: isActive ? palette.successText : palette.ctaFg },
                          ]}
                        >
                          {isActive ? 'Active #1' : isBusy ? '...' : 'Use #1'}
                        </Text>
                      </Pressable>
                    </View>
                    <Text style={[styles.meta, { color: palette.inkSecondary }]}>
                      Est: ~${preset.estimatedCostPerImageUsd.toFixed(4)}/img · ~$
                      {preset.estimatedCostPerReelUsd.toFixed(3)}/4-scene Reel
                    </Text>
                  </View>
                );
              })}
            </View>
          ) : null}

          {/* Bangladeshi Voiceover Switcher */}
          {ttsPresets.length > 0 ? (
            <View style={styles.stackSm}>
              <Text style={[styles.subHeading, { color: palette.ink }]}>
                Voiceover Switcher (Edge-TTS · Fish Audio · ElevenLabs)
              </Text>
              {ttsPresets.map((preset) => {
                const isActive =
                  preset.provider === 'edge-tts'
                    ? ttsProvider === 'edge-tts' && ttsEdgeVoice === preset.id
                    : ttsProvider === preset.provider;
                const isBusy = busyId === preset.id;
                return (
                  <View
                    key={preset.id}
                    style={[
                      styles.presetCard,
                      {
                        backgroundColor: isActive ? palette.navActive : palette.canvas,
                        borderColor: isActive ? palette.accentBorder : palette.border,
                      },
                    ]}
                  >
                    <View style={styles.rowBetween}>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.presetTitle, { color: palette.ink }]}>
                          {preset.label}
                        </Text>
                        <Text style={[styles.meta, { color: palette.inkMuted }]}>
                          {preset.gender} · {preset.locale}
                        </Text>
                      </View>
                      <Pressable
                        disabled={isActive || Boolean(busyId)}
                        onPress={() => void handleQuickVoicePreset(preset)}
                        style={[
                          styles.miniBtn,
                          {
                            backgroundColor: isActive ? palette.successBg : palette.ctaBg,
                            borderColor: isActive ? palette.successBorder : palette.ctaBg,
                            opacity: busyId && !isBusy ? 0.5 : 1,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.miniBtnText,
                            { color: isActive ? palette.successText : palette.ctaFg },
                          ]}
                        >
                          {isActive ? 'Active' : isBusy ? '...' : 'Use Voice'}
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                );
              })}

              <View
                style={[
                  styles.subCard,
                  { backgroundColor: palette.canvas, borderColor: palette.border },
                ]}
              >
                <Text style={[styles.meta, { color: palette.inkSecondary }]}>
                  Env Keys — Fish Audio:{' '}
                  <Text
                    style={{
                      fontWeight: '700',
                      color: fishConfigured ? palette.successText : palette.warnText,
                    }}
                  >
                    {fishConfigured ? 'Connected' : 'Missing'}
                  </Text>{' '}
                  · ElevenLabs:{' '}
                  <Text
                    style={{
                      fontWeight: '700',
                      color: elevenConfigured ? palette.successText : palette.warnText,
                    }}
                  >
                    {elevenConfigured ? 'Connected' : 'Missing'}
                  </Text>
                </Text>

                <Field
                  label="Fish Audio Reference / Clone Voice ID"
                  value={ttsFishAudioVoiceId}
                  onChangeText={setTtsFishAudioVoiceId}
                  placeholder="753bdb3e68de4e02b0ec0070616149ae"
                  autoCapitalize="none"
                />
                <Field
                  label="Fish Audio Model Header (s2.1-pro-free or s2.1-pro)"
                  value={ttsFishAudioModel}
                  onChangeText={setTtsFishAudioModel}
                  placeholder="s2.1-pro-free"
                  autoCapitalize="none"
                />
                <Field
                  label="ElevenLabs Custom Voice ID"
                  value={ttsElevenLabsVoiceId}
                  onChangeText={setTtsElevenLabsVoiceId}
                  placeholder="Paste ElevenLabs Voice ID"
                  autoCapitalize="none"
                />
                <Field
                  label="ElevenLabs Model ID (eleven_v3 for Bengali)"
                  value={ttsElevenLabsModelId}
                  onChangeText={setTtsElevenLabsModelId}
                  placeholder="eleven_v3"
                  autoCapitalize="none"
                />
                <Field
                  label="Bengali Font (Images & Reels)"
                  value={bengaliFont}
                  onChangeText={setBengaliFont}
                  placeholder="Hind Siliguri"
                />
                <Field
                  label="English Font (blank = Auto Calibri / Carlito)"
                  value={englishFont}
                  onChangeText={setEnglishFont}
                  placeholder="Auto"
                />

                <View style={styles.btnRow}>
                  <View style={{ flex: 1 }}>
                    <PrimaryButton
                      title={testingVoice ? 'Testing...' : 'Verify Voice API'}
                      variant="secondary"
                      loading={testingVoice}
                      onPress={() => void handleTestVoiceSynth()}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <PrimaryButton
                      title={saving ? 'Saving...' : 'Save AI Config'}
                      loading={saving}
                      onPress={() => void handleSaveSettings()}
                    />
                  </View>
                </View>
              </View>
            </View>
          ) : null}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 15,
    gap: 12,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  kicker: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.7,
  },
  heading: {
    fontSize: 16,
    fontWeight: '700',
    marginTop: 2,
  },
  sourcePill: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    fontSize: 11,
    fontWeight: '600',
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 6,
  },
  stack: { gap: 14 },
  stackSm: { gap: 8 },
  subCard: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    gap: 10,
  },
  subHeading: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  kpiRow: {
    flexDirection: 'row',
    gap: 8,
  },
  kpiCell: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 10,
    padding: 9,
    gap: 2,
  },
  kpiLabel: {
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  kpiVal: {
    fontSize: 13.5,
    fontWeight: '700',
    fontFamily: 'monospace',
  },
  presetCard: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 11,
    gap: 5,
  },
  presetTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  monoSmall: {
    fontSize: 11,
    fontFamily: 'monospace',
  },
  meta: {
    fontSize: 12,
  },
  miniBtn: {
    minHeight: 44,
    minWidth: 74,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  btnRow: {
    flexDirection: 'row',
    gap: 10,
  },
});
