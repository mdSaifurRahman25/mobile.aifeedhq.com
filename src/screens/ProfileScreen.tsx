import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import * as Updates from 'expo-updates';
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
import { TenantMemberItem, UserProfilePayload } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { BrandHeader } from '../components/BrandHeader';
import {
  Field,
  NoticeBanner,
  PrimaryButton,
} from '../components/FormPrimitives';
import { ThemeMode, useTheme } from '../theme/tokens';
import { getDeviceTimeZone } from '../utils/timezone';

export function ProfileScreen() {
  const navigation = useNavigation<{ navigate: (name: string) => void }>();
  const { palette, themeMode, setThemeMode } = useTheme();
  const {
    meData,
    tenants,
    activeTenantId,
    isTenantAdmin,
    isOperator,
    selectTenant,
    refreshMe,
    createTenant,
    signOut,
  } = useAuth();

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [timezone, setTimezone] = useState(() => getDeviceTimeZone());
  const [bio, setBio] = useState('');

  const [members, setMembers] = useState<TenantMemberItem[]>([]);
  const [inviteEmail, setInviteEmail] = useState('');
  const [newOrgName, setNewOrgName] = useState('');

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [inviting, setInviting] = useState(false);
  const [creatingOrg, setCreatingOrg] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    const [profRes, memRes] = await Promise.all([
      apiV1Request<UserProfilePayload>('/api/v1/profile'),
      activeTenantId && isTenantAdmin
        ? apiV1Request<{ members: TenantMemberItem[] }>(
            `/api/v1/tenants/${encodeURIComponent(activeTenantId)}/members`,
            { tenantId: activeTenantId },
          )
        : Promise.resolve({
            ok: true,
            status: 200,
            data: { members: [] },
            errorMessage: null,
            errorCode: null,
          }),
    ]);

    if (profRes.ok && profRes.data) {
      setName(profRes.data.user.name || '');
      setPhone(profRes.data.profile.phone || '');
      setBio(profRes.data.profile.bio || '');
      setTimezone(
        profRes.data.profile.timezone && profRes.data.profile.timezone !== 'UTC'
          ? profRes.data.profile.timezone
          : getDeviceTimeZone(),
      );
    }
    if (memRes.ok && memRes.data) {
      setMembers(memRes.data.members);
    }
  }, [activeTenantId, isTenantAdmin]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      await fetchData();
    } finally {
      setLoading(false);
    }
  }, [fetchData]);

  useEffect(() => {
    let active = true;
    void (async () => {
      if (!active) return;
      await fetchData();
    })();
    return () => {
      active = false;
    };
  }, [fetchData]);

  async function handleSaveProfile() {
    setSaving(true);
    setNotice(null);
    setError(null);
    try {
      const res = await apiV1Request<UserProfilePayload>('/api/v1/profile', {
        method: 'PATCH',
        body: {
          name: name.trim(),
          phone: phone.trim(),
          timezone: timezone.trim(),
          bio: bio.trim(),
        },
      });
      if (!res.ok) {
        setError(res.errorMessage || 'Could not save profile');
        return;
      }
      await refreshMe();
      setNotice('Profile and location timezone saved.');
    } finally {
      setSaving(false);
    }
  }

  async function handleInviteMember() {
    if (!activeTenantId || !inviteEmail.trim()) return;
    setInviting(true);
    setNotice(null);
    setError(null);
    try {
      const res = await apiV1Request(
        `/api/v1/tenants/${encodeURIComponent(activeTenantId)}/members`,
        {
          method: 'POST',
          tenantId: activeTenantId,
          body: { email: inviteEmail.trim().toLowerCase(), role: 'TENANT_MEMBER' },
        },
      );
      if (!res.ok) {
        setError(res.errorMessage || 'Could not invite member');
        return;
      }
      setInviteEmail('');
      setNotice('Team member invited.');
      await loadData();
    } finally {
      setInviting(false);
    }
  }

  async function handleCreateOrg() {
    if (!newOrgName.trim()) return;
    setCreatingOrg(true);
    setNotice(null);
    setError(null);
    try {
      const res = await createTenant(newOrgName, 'BDT');
      if (!res.ok) {
        setError(res.error || 'Could not create organization');
        return;
      }
      setNewOrgName('');
      setNotice('New organization created and activated.');
    } finally {
      setCreatingOrg(false);
    }
  }

  async function handleCheckAppUpdate() {
    setNotice(null);
    setError(null);
    if (__DEV__ || !Updates.isEnabled) {
      setNotice('OTA update check runs in compiled preview/production builds.');
      return;
    }
    setCheckingUpdate(true);
    try {
      const check = await Updates.checkForUpdateAsync();
      if (!check.isAvailable) {
        setNotice(
          `Already on latest update (${Updates.updateId ? Updates.updateId.slice(0, 8) : 'embedded'}).`,
        );
        return;
      }
      const fetched = await Updates.fetchUpdateAsync();
      if (fetched.isNew) {
        setNotice('Update downloaded — reloading app...');
        await Updates.reloadAsync();
      } else {
        setNotice('Latest update bundle is already active.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to check for updates');
    } finally {
      setCheckingUpdate(false);
    }
  }

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: palette.canvas }]}
      edges={['top']}
    >
      <BrandHeader
        title="Account & More"
        subtitle={meData?.user.email || ''}
      />

      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={loading}
            onRefresh={() => void loadData()}
            tintColor={palette.accent}
          />
        }
      >
        <NoticeBanner message={notice} tone="success" />
        <NoticeBanner message={error} tone="error" />

        {/* Workspace & Account Shortcuts (Material 3 List Rows) */}
        <View
          style={[
            styles.panel,
            { backgroundColor: palette.surface, borderColor: palette.border, gap: 8 },
          ]}
        >
          <Text style={[styles.panelTitle, { color: palette.ink }]}>
            Workspace &amp; Billing
          </Text>
          {[
            {
              route: 'Channels',
              title: 'Channels & Workspaces',
              sub: 'Connected social pages & AI Brain settings',
              icon: 'share-social-outline' as const,
            },
            {
              route: 'Billing',
              title: 'Billing & Credits',
              sub: 'Monthly plan usage & wallet balance',
              icon: 'card-outline' as const,
            },
            ...(isOperator
              ? [
                  {
                    route: 'Admin',
                    title: 'Admin Console',
                    sub: 'Platform AI models, voice & operator controls',
                    icon: 'shield-checkmark-outline' as const,
                  },
                ]
              : []),
          ].map((item) => (
            <Pressable
              key={item.route}
              onPress={() => navigation.navigate(item.route)}
              style={({ pressed }) => [
                styles.navHubRow,
                {
                  backgroundColor: pressed ? palette.navActive : palette.canvas,
                  borderColor: palette.border,
                },
              ]}
            >
              <View
                style={[
                  styles.navIconWrap,
                  { backgroundColor: palette.accentSoft },
                ]}
              >
                <Ionicons name={item.icon} size={20} color={palette.accentInk} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.memberName, { color: palette.ink }]}>
                  {item.title}
                </Text>
                <Text style={[styles.memberSub, { color: palette.inkMuted }]}>
                  {item.sub}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={palette.inkMuted} />
            </Pressable>
          ))}
        </View>

        {/* Theme Switcher */}
        <View
          style={[
            styles.panel,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <Text style={[styles.panelTitle, { color: palette.ink }]}>
            Appearance
          </Text>
          <View style={styles.themeRow}>
            {(['auto', 'light', 'dark'] as ThemeMode[]).map((m) => {
              const active = themeMode === m;
              return (
                <Pressable
                  key={m}
                  onPress={() => setThemeMode(m)}
                  style={[
                    styles.themeChip,
                    {
                      backgroundColor: active ? palette.ctaBg : palette.canvas,
                      borderColor: active ? palette.ctaBg : palette.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.themeText,
                      { color: active ? '#FFFFFF' : palette.inkSecondary },
                    ]}
                  >
                    {m.toUpperCase()}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Profile & Timezone */}
        <View
          style={[
            styles.panel,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <Text style={[styles.panelTitle, { color: palette.ink }]}>
            Profile & Timezone
          </Text>
          <Field
            label="Full Name"
            value={name}
            onChangeText={setName}
            placeholder="Your Name"
          />
          <Field
            label="Phone"
            value={phone}
            onChangeText={setPhone}
            placeholder="+88017..."
            keyboardType="phone-pad"
          />

          <View style={styles.tzRow}>
            <View style={{ flex: 1 }}>
              <Field
                label="Location IANA Timezone"
                value={timezone}
                onChangeText={setTimezone}
                placeholder="Asia/Dhaka"
                autoCapitalize="none"
              />
            </View>
            <Pressable
              onPress={() => setTimezone(getDeviceTimeZone())}
              style={[
                styles.detectBtn,
                { borderColor: palette.border, backgroundColor: palette.elevated },
              ]}
            >
              <Text style={[styles.detectText, { color: palette.ink }]}>
                Detect
              </Text>
            </Pressable>
          </View>

          <Field
            label="Bio"
            value={bio}
            onChangeText={setBio}
            placeholder="Founder, Content Strategist..."
            multiline
          />

          <PrimaryButton
            title={saving ? 'Saving...' : 'Save Profile'}
            loading={saving}
            onPress={() => void handleSaveProfile()}
          />
        </View>

        {/* Active Organization Switcher */}
        {tenants.length > 0 ? (
          <View
            style={[
              styles.panel,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <Text style={[styles.panelTitle, { color: palette.ink }]}>
              Organizations ({tenants.length})
            </Text>
            {tenants.map((t) => {
              const isCurrent = t.id === activeTenantId;
              return (
                <Pressable
                  key={t.id}
                  onPress={() => void selectTenant(t.id)}
                  style={[
                    styles.memberRow,
                    {
                      backgroundColor: isCurrent ? palette.accentSoft : palette.canvas,
                      borderColor: isCurrent ? palette.accentBorder : palette.border,
                    },
                  ]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.memberName, { color: palette.ink }]}>
                      {t.name}
                    </Text>
                    <Text style={[styles.memberSub, { color: palette.inkMuted }]}>
                      {t.role === 'TENANT_ADMIN' ? 'Admin' : 'Member'}
                    </Text>
                  </View>
                  <Text style={[styles.memberStatus, { color: palette.accentInk }]}>
                    {isCurrent ? 'ACTIVE' : 'SWITCH'}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}

        {/* Team & Organizations */}
        <View
          style={[
            styles.panel,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <Text style={[styles.panelTitle, { color: palette.ink }]}>
            {isTenantAdmin ? `Team Members (${members.length})` : 'Team Access (Member)'}
          </Text>
          {!isTenantAdmin ? (
            <Text style={[styles.memberSub, { color: palette.inkSecondary }]}>
              Only an Organization Admin can view or invite organization team members.
            </Text>
          ) : null}
          {members.map((m) => (
            <View
              key={m.id}
              style={[
                styles.memberRow,
                { backgroundColor: palette.canvas, borderColor: palette.border },
              ]}
            >
              <View style={{ flex: 1 }}>
                <Text style={[styles.memberName, { color: palette.ink }]}>
                  {m.name || m.email}
                </Text>
                <Text style={[styles.memberSub, { color: palette.inkMuted }]}>
                  {m.email} · {m.role}
                </Text>
              </View>
              <Text style={[styles.memberStatus, { color: palette.accentInk }]}>
                {m.status}
              </Text>
            </View>
          ))}

          {isTenantAdmin ? (
            <View style={{ gap: 10, paddingTop: 4 }}>
              <Field
                label="Invite Team Member by Email"
                value={inviteEmail}
                onChangeText={setInviteEmail}
                placeholder="teammate@domain.com"
                autoCapitalize="none"
                keyboardType="email-address"
              />
              <PrimaryButton
                title={inviting ? 'Inviting...' : 'Send Team Invite'}
                variant="secondary"
                loading={inviting}
                onPress={() => void handleInviteMember()}
              />
            </View>
          ) : null}

          <View style={[styles.divider, { backgroundColor: palette.border }]} />
          <Field
            label="Create New Organization"
            value={newOrgName}
            onChangeText={setNewOrgName}
            placeholder="Agency Client Workspace"
          />
          <PrimaryButton
            title={creatingOrg ? 'Creating...' : 'Create Organization'}
            variant="secondary"
            loading={creatingOrg}
            onPress={() => void handleCreateOrg()}
          />
        </View>

        {/* App Build & OTA Updates */}
        <View
          style={[
            styles.panel,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <Text style={[styles.panelTitle, { color: palette.ink }]}>
            App Updates &amp; Version
          </Text>
          <Text style={[styles.memberSub, { color: palette.inkMuted }]}>
            Channel: {Updates.channel || 'preview'} · Runtime: {Updates.runtimeVersion || '1.0.0'} · Build:{' '}
            {Updates.updateId ? Updates.updateId.slice(0, 8) : 'embedded'}
          </Text>
          <PrimaryButton
            title={checkingUpdate ? 'Checking for Updates...' : 'Check & Apply App Update'}
            variant="secondary"
            loading={checkingUpdate}
            onPress={() => void handleCheckAppUpdate()}
          />
        </View>

        <PrimaryButton
          title="Sign Out"
          variant="danger"
          onPress={() => void signOut()}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: 16, gap: 14 },
  quickNavRow: { flexDirection: 'row', gap: 10 },
  navHubRow: {
    minHeight: 56,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  navIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  panel: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 15,
    gap: 12,
  },
  panelTitle: { fontSize: 15.5, fontWeight: '700' },
  themeRow: { flexDirection: 'row', gap: 8 },
  themeChip: {
    flex: 1,
    minHeight: 42,
    borderWidth: 1,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  themeText: { fontSize: 12.5, fontWeight: '700' },
  tzRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  detectBtn: {
    minHeight: 46,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 14,
    justifyContent: 'center',
  },
  detectText: { fontSize: 13, fontWeight: '600' },
  memberRow: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  memberName: { fontSize: 13.5, fontWeight: '600' },
  memberSub: { fontSize: 11.5 },
  memberStatus: { fontSize: 11.5, fontWeight: '700', textTransform: 'uppercase' },
  divider: { height: 1, marginVertical: 4 },
});
