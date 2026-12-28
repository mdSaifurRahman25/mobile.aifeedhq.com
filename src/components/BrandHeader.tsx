import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useAuth } from '../auth/AuthContext';
import { useTheme } from '../theme/tokens';

export function BrandHeader({
  title,
  subtitle,
}: {
  title: string;
  subtitle?: string;
}) {
  const { palette, themeMode, cycleThemeMode } = useTheme();
  const { tenants, activeTenant, selectTenant, meData } = useAuth();
  const [orgModalOpen, setOrgModalOpen] = useState(false);

  const themeIcon =
    themeMode === 'dark'
      ? 'moon'
      : themeMode === 'light'
        ? 'sunny'
        : 'contrast';

  return (
    <View
      style={[
        styles.bar,
        { backgroundColor: palette.surface, borderBottomColor: palette.border },
      ]}
    >
      <View style={styles.left}>
        <View style={styles.brandRow}>
          <View style={[styles.logoDot, { backgroundColor: palette.ctaBg }]}>
            <Ionicons name="sparkles" size={14} color="#FFFFFF" />
          </View>
          <Text style={[styles.title, { color: palette.ink }]} numberOfLines={1}>
            {title}
          </Text>
          {meData?.user.platformRole === 'SUPER_ADMIN' ? (
            <View
              style={[
                styles.roleTag,
                {
                  backgroundColor: palette.accentSoft,
                  borderColor: palette.accentBorder,
                },
              ]}
            >
              <Text style={[styles.roleText, { color: palette.accentInk }]}>
                SUPER ADMIN
              </Text>
            </View>
          ) : null}
        </View>
        {subtitle ? (
          <Text style={[styles.subtitle, { color: palette.inkMuted }]} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>

      <View style={styles.actions}>
        {tenants.length > 0 ? (
          <Pressable
            onPress={() => setOrgModalOpen(true)}
            style={[
              styles.orgBtn,
              { backgroundColor: palette.canvas, borderColor: palette.border },
            ]}
          >
            <Text style={[styles.orgText, { color: palette.ink }]} numberOfLines={1}>
              {activeTenant?.name || 'Organization'}
            </Text>
            <Ionicons name="chevron-down" size={14} color={palette.inkMuted} />
          </Pressable>
        ) : null}

        <Pressable
          onPress={cycleThemeMode}
          accessibilityLabel="Toggle theme"
          style={[
            styles.iconBtn,
            { backgroundColor: palette.canvas, borderColor: palette.border },
          ]}
        >
          <Ionicons name={themeIcon} size={18} color={palette.ink} />
        </Pressable>
      </View>

      <Modal
        visible={orgModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setOrgModalOpen(false)}
      >
        <Pressable
          style={styles.backdrop}
          onPress={() => setOrgModalOpen(false)}
        >
          <View
            style={[
              styles.modalCard,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <Text style={[styles.modalTitle, { color: palette.ink }]}>
              Switch Organization
            </Text>
            <ScrollView style={styles.modalList}>
              {tenants.map((t) => {
                const selected = t.id === activeTenant?.id;
                return (
                  <Pressable
                    key={t.id}
                    onPress={() => {
                      void selectTenant(t.id);
                      setOrgModalOpen(false);
                    }}
                    style={[
                      styles.orgOption,
                      {
                        borderColor: selected ? palette.accentBorder : palette.border,
                        backgroundColor: selected ? palette.navActive : palette.canvas,
                      },
                    ]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.orgOptName, { color: palette.ink }]}>
                        {t.name}
                      </Text>
                      <Text style={[styles.orgOptRole, { color: palette.inkMuted }]}>
                        {t.role} · {t.preferredCurrency}
                      </Text>
                    </View>
                    {selected ? (
                      <Ionicons name="checkmark-circle" size={20} color={palette.accent} />
                    ) : null}
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  left: {
    flex: 1,
    gap: 2,
  },
  brandRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  logoDot: {
    width: 24,
    height: 24,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 15.5,
    fontWeight: '700',
  },
  roleTag: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  roleText: {
    fontSize: 9.5,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 12,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  orgBtn: {
    minHeight: 40,
    maxWidth: 118,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  orgText: {
    fontSize: 12.5,
    fontWeight: '600',
    flexShrink: 1,
  },
  iconBtn: {
    minHeight: 40,
    minWidth: 40,
    borderWidth: 1,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    maxHeight: '70%',
    gap: 12,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  modalList: {
    gap: 8,
  },
  orgOption: {
    minHeight: 54,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  orgOptName: {
    fontSize: 14.5,
    fontWeight: '600',
  },
  orgOptRole: {
    fontSize: 12,
  },
});
