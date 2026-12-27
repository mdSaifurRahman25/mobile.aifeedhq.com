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
import { BillingSummaryPayload, PlanItem } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { BrandHeader } from '../components/BrandHeader';
import { NoticeBanner, PrimaryButton } from '../components/FormPrimitives';
import { QuotaBar } from '../components/MetricCard';
import { StatusBadge } from '../components/StatusBadge';
import { useTheme } from '../theme/tokens';
import { formatDateTimeInZone } from '../utils/timezone';

export function BillingScreen() {
  const { palette } = useTheme();
  const { activeTenantId, activeTenant, isTenantAdmin, isSuperAdmin, meData } =
    useAuth();

  const [plans, setPlans] = useState<PlanItem[]>([]);
  const [summary, setSummary] = useState<BillingSummaryPayload | null>(null);
  const [currency, setCurrency] = useState<'BDT' | 'USD'>(
    activeTenant?.preferredCurrency === 'USD' ? 'USD' : 'BDT',
  );
  const [loading, setLoading] = useState(false);
  const [busyPlan, setBusyPlan] = useState<string | null>(null);
  const [verifyingTx, setVerifyingTx] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fetchBilling = useCallback(async (tenantId: string) => {
    if (!tenantId) return;
    const [plansRes, summaryRes] = await Promise.all([
      apiV1Request<{ plans: PlanItem[] }>('/api/v1/billing/plans'),
      apiV1Request<BillingSummaryPayload>('/api/v1/billing/summary', {
        tenantId,
      }),
    ]);
    if (plansRes.ok && plansRes.data) setPlans(plansRes.data.plans);
    if (summaryRes.ok && summaryRes.data) {
      setSummary(summaryRes.data);
      setError(null);
    } else if (!summaryRes.ok) {
      setError(summaryRes.errorMessage || 'Could not load billing summary');
    }
  }, []);

  const loadBilling = useCallback(
    async (tenantId: string) => {
      if (!tenantId) return;
      setLoading(true);
      try {
        await fetchBilling(tenantId);
      } finally {
        setLoading(false);
      }
    },
    [fetchBilling],
  );

  useEffect(() => {
    let active = true;
    void (async () => {
      if (!active) return;
      await fetchBilling(activeTenantId);
    })();
    return () => {
      active = false;
    };
  }, [activeTenantId, fetchBilling]);

  async function handleCheckout(planCode: PlanItem['code']) {
    if (!activeTenantId || !isTenantAdmin) return;
    setBusyPlan(planCode);
    setNotice(null);
    setError(null);
    try {
      const provider = currency === 'BDT' ? 'eps' : 'kelviq';
      const res = await apiV1Request<{
        checkoutUrl: string;
        merchantTransactionId: string;
      }>('/api/v1/billing/checkout', {
        method: 'POST',
        tenantId: activeTenantId,
        body: { checkoutType: 'subscription', planCode, provider, currency },
      });
      if (!res.ok || !res.data?.checkoutUrl) {
        setError(res.errorMessage || 'Could not initiate checkout');
        return;
      }
      await WebBrowser.openBrowserAsync(res.data.checkoutUrl);
      await loadBilling(activeTenantId);
    } finally {
      setBusyPlan(null);
    }
  }

  async function handleVerifyPayment(provider: 'eps' | 'kelviq', txId: string) {
    if (!activeTenantId || !isTenantAdmin) return;
    setVerifyingTx(txId);
    setError(null);
    try {
      const res = await apiV1Request(`/api/v1/billing/${provider}/verify`, {
        method: 'POST',
        tenantId: activeTenantId,
        body: { merchantTransactionId: txId },
      });
      if (!res.ok) {
        setError(res.errorMessage || `Could not verify ${provider.toUpperCase()} payment`);
        return;
      }
      setNotice(`${provider.toUpperCase()} payment verified and plan updated.`);
      await loadBilling(activeTenantId);
    } finally {
      setVerifyingTx(null);
    }
  }

  async function handlePortal() {
    if (!activeTenantId || !isTenantAdmin) return;
    const res = await apiV1Request<{ url: string }>('/api/v1/billing/portal', {
      method: 'POST',
      tenantId: activeTenantId,
    });
    if (!res.ok || !res.data?.url) {
      setError(res.errorMessage || 'Stripe billing portal unavailable');
      return;
    }
    await WebBrowser.openBrowserAsync(res.data.url);
  }

  const userTz = meData?.user?.timezone;

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: palette.canvas }]}
      edges={['top']}
    >
      <BrandHeader
        title="Billing & Quota"
        subtitle="EPS (BDT) & Stripe (USD) Subscriptions"
      />

      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={loading}
            onRefresh={() => void loadBilling(activeTenantId)}
            tintColor={palette.accent}
          />
        }
      >
        <NoticeBanner message={notice} tone="success" />
        <NoticeBanner message={error} tone="error" />

        {summary ? (
          <View
            style={[
              styles.panel,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <View style={styles.rowBetween}>
              <View>
                <Text style={[styles.planTitle, { color: palette.ink }]}>
                  {summary.plan.name} Plan
                </Text>
                <Text style={[styles.subText, { color: palette.inkMuted }]}>
                  Period {summary.usage.periodKey} ·{' '}
                  {summary.subscription.provider.toUpperCase()}
                </Text>
              </View>
              <StatusBadge status={summary.subscription.status} />
            </View>

            <QuotaBar
              label="Monthly Posts"
              used={summary.usage.postsUsed}
              limit={summary.usage.postLimit}
            />
            <QuotaBar
              label="Monthly Auto-Replies"
              used={summary.usage.repliesUsed}
              limit={summary.usage.replyLimit}
            />

            {summary.subscription.hasStripeCustomer && isTenantAdmin ? (
              <PrimaryButton
                title="Open Stripe Customer Portal"
                variant="secondary"
                onPress={() => void handlePortal()}
              />
            ) : null}
          </View>
        ) : null}

        {/* Currency Switcher */}
        <View style={styles.currencyRow}>
          {(['BDT', 'USD'] as const).map((cur) => {
            const active = currency === cur;
            return (
              <Pressable
                key={cur}
                onPress={() => setCurrency(cur)}
                style={[
                  styles.curBtn,
                  {
                    backgroundColor: active ? palette.ctaBg : palette.surface,
                    borderColor: active ? palette.ctaBg : palette.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.curText,
                    { color: active ? '#FFFFFF' : palette.inkSecondary },
                  ]}
                >
                  {cur === 'BDT' ? 'BDT (৳) · EPS Gateway' : 'USD ($) · Kelviq'}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Plans List */}
        {plans.map((p) => {
          const current = summary?.plan.code === p.code;
          const priceLabel =
            currency === 'BDT'
              ? `৳${p.priceBdt.toLocaleString()}/mo`
              : `$${p.priceUsd}/mo`;

          return (
            <View
              key={p.code}
              style={[
                styles.panel,
                {
                  backgroundColor: palette.surface,
                  borderColor: current ? palette.accentBorder : palette.border,
                },
              ]}
            >
              <View style={styles.rowBetween}>
                <Text style={[styles.planTitle, { color: palette.ink }]}>{p.name}</Text>
                <Text style={[styles.price, { color: palette.accentInk }]}>
                  {priceLabel}
                </Text>
              </View>
              <Text style={[styles.desc, { color: palette.inkSecondary }]}>
                {p.description}
              </Text>
              <Text style={[styles.limits, { color: palette.inkMuted }]}>
                {p.monthlyPostLimit} posts · {p.monthlyReplyLimit} replies ·{' '}
                {p.maxWorkspaces} workspaces · {p.maxChannels} channels
              </Text>
              {p.code !== 'free' && isTenantAdmin ? (
                <PrimaryButton
                  title={
                    current
                      ? 'Current Active Plan'
                      : busyPlan === p.code
                        ? 'Opening Checkout...'
                        : `Upgrade via ${currency === 'BDT' ? 'EPS' : 'Kelviq'}`
                  }
                  disabled={current}
                  loading={busyPlan === p.code}
                  onPress={() => void handleCheckout(p.code)}
                />
              ) : null}
            </View>
          );
        })}

        {/* Transactions */}
        {summary && summary.transactions.length > 0 ? (
          <View
            style={[
              styles.panel,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <Text style={[styles.planTitle, { color: palette.ink }]}>
              Payment History
            </Text>
            {summary.transactions.map((tx) => (
              <View
                key={tx.id}
                style={[
                  styles.txRow,
                  { backgroundColor: palette.canvas, borderColor: palette.border },
                ]}
              >
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={[styles.txTitle, { color: palette.ink }]}>
                    {tx.planCode.toUpperCase()} · {tx.amount} {tx.currency} ({tx.provider})
                  </Text>
                  <Text style={[styles.subText, { color: palette.inkMuted }]}>
                    {tx.merchantTransactionId} · {formatDateTimeInZone(tx.createdAt, userTz)}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end', gap: 6 }}>
                  <StatusBadge status={tx.status} />
                  {(tx.provider === 'eps' || tx.provider === 'kelviq') &&
                  tx.status !== 'succeeded' &&
                  isTenantAdmin ? (
                    <Pressable
                      onPress={() =>
                        void handleVerifyPayment(
                          tx.provider === 'kelviq' ? 'kelviq' : 'eps',
                          tx.merchantTransactionId,
                        )
                      }
                    >
                      <Text style={[styles.verifyLink, { color: palette.accentInk }]}>
                        {verifyingTx === tx.merchantTransactionId ? 'Checking...' : 'Verify'}
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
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
    gap: 11,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  planTitle: { fontSize: 16, fontWeight: '700' },
  price: { fontSize: 16, fontWeight: '700' },
  subText: { fontSize: 12 },
  desc: { fontSize: 13.5, lineHeight: 19 },
  limits: { fontSize: 12 },
  currencyRow: { flexDirection: 'row', gap: 8 },
  curBtn: {
    flex: 1,
    minHeight: 44,
    borderWidth: 1,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  curText: { fontSize: 12.5, fontWeight: '700' },
  txRow: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 11,
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
  },
  txTitle: { fontSize: 13.5, fontWeight: '600' },
  verifyLink: { fontSize: 12.5, fontWeight: '700' },
});
