import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { OrdersIcon } from '../../components/Icons';
import type { SelectedServiceItem } from '../../components/SubServiceSheet';
import { formatServicePrice } from '../../components/SubServiceSheet';
import { getCustomerOrders, type OrderRecord } from '../../services/consumerApi';
import {
  getMemoryCachedOrders,
  hasApiDataChanged,
  isOrdersCacheStale,
  loadCachedOrders,
  saveCachedOrders,
} from '../../services/homeCacheService';
import { colors, elevation, gradients } from '../../theme/colors';
import { typography } from '../../theme/typography';

type OrdersSubTab = 'active' | 'canceled';

function isCanceledOrderStatus(status?: string): boolean {
  const s = (status || '').trim().toLowerCase();
  return s === 'canceled' || s === 'cancelled';
}

type Props = {
  customerPhone?: string;
  latestOrder?: OrderRecord | null;
  selectedItems: SelectedServiceItem[];
  onBrowseServices: () => void;
};

/**
 * Orders tab sharing the common AppHeader and AppFooter.
 * Hydrates immediately from cached orders, skips API refresh if refreshed within
 * the last 30 seconds, and updates UI only when freshly fetched data changed.
 */
export function OrdersTab({
  customerPhone = '',
  latestOrder = null,
  selectedItems,
  onBrowseServices,
}: Props) {
  const initialMemoryEntry = getMemoryCachedOrders(customerPhone);
  const [orders, setOrders] = useState<OrderRecord[]>(
    initialMemoryEntry?.orders ?? [],
  );
  const [loading, setLoading] = useState(
    Boolean(customerPhone.trim()) && !initialMemoryEntry,
  );
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [subTab, setSubTab] = useState<OrdersSubTab>('active');

  const ordersRef = useRef<OrderRecord[]>(orders);
  ordersRef.current = orders;

  const fetchOrdersFromApi = useCallback(
    async (isManualRefresh: boolean, hasCachedSnapshot: boolean) => {
      if (!customerPhone.trim()) {
        setLoading(false);
        setRefreshing(false);
        return;
      }
      if (isManualRefresh) {
        setRefreshing(true);
      } else if (!hasCachedSnapshot) {
        setLoading(true);
      }
      setError(null);

      try {
        const list = await getCustomerOrders(customerPhone);
        await saveCachedOrders(customerPhone, list, Date.now());
        if (hasApiDataChanged(ordersRef.current, list)) {
          ordersRef.current = list;
          setOrders(list);
        }
      } catch (err) {
        if (!hasCachedSnapshot && ordersRef.current.length === 0) {
          setError(
            (err as { message?: string } | null)?.message ??
              'Could not load your orders.',
          );
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [customerPhone],
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!customerPhone.trim()) {
        setLoading(false);
        return;
      }

      const cached =
        getMemoryCachedOrders(customerPhone) ??
        (await loadCachedOrders(customerPhone));
      if (cancelled) {
        return;
      }

      if (cached) {
        if (hasApiDataChanged(ordersRef.current, cached.orders)) {
          ordersRef.current = cached.orders;
          setOrders(cached.orders);
        }
        setLoading(false);

        // Only call API again if last refresh was more than 30 seconds ago
        if (isOrdersCacheStale(cached.lastFetchedAt)) {
          await fetchOrdersFromApi(false, true);
        }
      } else {
        await fetchOrdersFromApi(false, false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [customerPhone, fetchOrdersFromApi]);

  const loadOrders = useCallback(
    (isRefresh = false) =>
      fetchOrdersFromApi(isRefresh, ordersRef.current.length > 0),
    [fetchOrdersFromApi],
  );

  const mergedOrders = useMemo(() => {
    if (!latestOrder) {
      return orders;
    }
    const exists = orders.some(
      o => o._id === latestOrder._id || o.orderId === latestOrder.orderId,
    );
    if (exists) {
      return orders.map(o =>
        o._id === latestOrder._id || o.orderId === latestOrder.orderId
          ? latestOrder
          : o,
      );
    }
    return [latestOrder, ...orders];
  }, [orders, latestOrder]);

  const { activeAndCompletedOrders, canceledOrders } = useMemo(() => {
    const other: OrderRecord[] = [];
    const canceled: OrderRecord[] = [];
    for (const ord of mergedOrders) {
      if (isCanceledOrderStatus(ord.status)) {
        canceled.push(ord);
      } else {
        other.push(ord);
      }
    }
    return { activeAndCompletedOrders: other, canceledOrders: canceled };
  }, [mergedOrders]);

  const displayedOrders =
    subTab === 'canceled' ? canceledOrders : activeAndCompletedOrders;

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => loadOrders(true)}
          colors={[colors.primary]}
          tintColor={colors.primary}
        />
      }>
      <Text style={styles.heading}>My Orders</Text>
      <Text style={styles.subheading}>
        Track your instant dispatches and scheduled home visits
      </Text>

      {/* 2-Tab Switcher: All Tasks (non-canceled) vs Canceled */}
      <View style={styles.tabsTrack} testID="orders-subtabs">
        <TouchableOpacity
          testID="orders-tab-active"
          style={[styles.tabBtn, subTab === 'active' && styles.tabBtnActive]}
          onPress={() => setSubTab('active')}
          activeOpacity={0.85}>
          <Text
            style={[
              styles.tabBtnText,
              subTab === 'active'
                ? styles.tabBtnTextActive
                : styles.tabBtnTextInactive,
            ]}>
            All Tasks ({activeAndCompletedOrders.length})
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          testID="orders-tab-canceled"
          style={[styles.tabBtn, subTab === 'canceled' && styles.tabBtnActive]}
          onPress={() => setSubTab('canceled')}
          activeOpacity={0.85}>
          <Text
            style={[
              styles.tabBtnText,
              subTab === 'canceled'
                ? styles.tabBtnTextActive
                : styles.tabBtnTextInactive,
            ]}>
            Canceled ({canceledOrders.length})
          </Text>
        </TouchableOpacity>
      </View>

      {subTab === 'active' &&
      selectedItems.length > 0 &&
      activeAndCompletedOrders.length === 0 ? (
        <View style={styles.draftCard}>
          <View style={styles.draftBadge}>
            <Text style={styles.draftBadgeText}>
              {selectedItems.length} Selected on Home
            </Text>
          </View>
          <Text style={styles.draftTitle}>Pending Service Selection</Text>
          {selectedItems.map((item, idx) => (
            <View
              key={`${item.categoryId}-${item.subCategory.id || idx}`}
              style={styles.draftRow}>
              <Text style={styles.draftName} numberOfLines={1}>
                {item.subCategory.icon || '🛠️'} {item.subCategory.name}
              </Text>
              <Text style={styles.draftPrice}>
                {formatServicePrice(
                  item.subCategory.price,
                  item.subCategory.basePrice,
                )}
              </Text>
            </View>
          ))}
          <TouchableOpacity
            style={styles.browseBtn}
            onPress={onBrowseServices}
            activeOpacity={0.9}>
            <Text style={styles.browseBtnText}>
              Return to Services &amp; Proceed
            </Text>
          </TouchableOpacity>
        </View>
      ) : null}

      {loading ? (
        <View style={styles.emptyCard}>
          <ActivityIndicator color={colors.primary} size="large" />
          <Text style={styles.emptyDesc}>Loading your orders from DB...</Text>
        </View>
      ) : error ? (
        <View style={styles.emptyCard}>
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity
            style={styles.browseBtn}
            onPress={() => loadOrders(false)}
            activeOpacity={0.9}>
            <Text style={styles.browseBtnText}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : displayedOrders.length > 0 ? (
        <View style={styles.ordersStack}>
          {displayedOrders.map(ord => {
            const canceled = isCanceledOrderStatus(ord.status);
            return (
              <View
                key={ord._id || ord.orderId}
                style={styles.orderCard}
                testID={`order-history-card-${ord.orderId}`}>
                <View style={styles.orderTopRow}>
                  <Text style={styles.orderId}>#{ord.orderId}</Text>
                  <View
                    style={[
                      styles.statusPill,
                      canceled && styles.statusPillCanceled,
                    ]}>
                    <Text
                      style={[
                        styles.statusPillText,
                        canceled && styles.statusPillTextCanceled,
                      ]}>
                      {ord.status}
                    </Text>
                  </View>
                </View>
                <Text style={styles.orderTitle}>{ord.taskTitle}</Text>
                {ord.agentName ? (
                  <Text style={styles.orderMeta}>
                    Agent: {ord.agentName} ({ord.agentId})
                  </Text>
                ) : null}
                <View style={styles.orderBottomRow}>
                  <Text style={styles.orderMeta}>
                    Payment: {ord.paymentStatus || 'Pending'}
                  </Text>
                  <Text style={styles.orderPrice}>
                    ₹{Number(ord.totalPrice || 0).toLocaleString('en-IN')}
                  </Text>
                </View>
              </View>
            );
          })}
        </View>
      ) : (
        <View style={styles.emptyCard} testID="orders-empty-state">
          <View style={styles.emptyIconCircle}>
            <OrdersIcon color={colors.primary} size={28} />
          </View>
          <Text style={styles.emptyTitle}>
            {subTab === 'canceled'
              ? 'No canceled tasks'
              : 'No active orders yet'}
          </Text>
          <Text style={styles.emptyDesc}>
            {subTab === 'canceled'
              ? 'Canceled requests and orders will appear here.'
              : 'Select a parent service and child task on the Home tab to book a verified Kweecko professional for your home.'}
          </Text>
          {subTab === 'active' ? (
            <TouchableOpacity
              style={styles.browseBtn}
              onPress={onBrowseServices}
              activeOpacity={0.9}>
              <Text style={styles.browseBtnText}>Explore Services</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  content: {
    padding: 16,
    gap: 14,
  },
  heading: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 22,
    color: colors.onSurface,
  },
  subheading: {
    fontFamily: typography.fontFamily,
    fontSize: 13.5,
    color: colors.onSurfaceVariant,
    marginTop: -8,
  },
  tabsTrack: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceContainerLow,
    borderWidth: 1,
    borderColor: colors.surfaceContainer,
    borderRadius: 999,
    padding: 4,
    gap: 4,
  },
  tabBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 999,
  },
  tabBtnActive: {
    backgroundColor: colors.surfaceContainerLowest,
    ...elevation.shadowSm,
  },
  tabBtnText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 12.5,
  },
  tabBtnTextActive: {
    color: colors.onSurface,
  },
  tabBtnTextInactive: {
    color: colors.onSurfaceVariant,
  },
  draftCard: {
    backgroundColor: colors.surfaceContainerLowest,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(79, 70, 229, 0.25)',
    padding: 16,
    gap: 10,
    ...elevation.shadowSm,
  },
  draftBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: 'rgba(0, 196, 159, 0.14)',
  },
  draftBadgeText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 11,
    color: colors.secondaryDark,
  },
  draftTitle: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 15,
    color: colors.onSurface,
  },
  draftRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  draftName: {
    flex: 1,
    fontFamily: typography.fontFamily,
    fontSize: 13,
    color: colors.onSurface,
  },
  draftPrice: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 13,
    color: colors.primary,
  },
  ordersStack: {
    gap: 12,
  },
  orderCard: {
    backgroundColor: colors.surfaceContainerLowest,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.surfaceContainerHigh,
    padding: 16,
    gap: 6,
    ...elevation.shadowSm,
  },
  orderTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  orderId: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 13,
    color: colors.primaryDark,
  },
  statusPill: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: colors.surfaceContainerHigh,
  },
  statusPillCanceled: {
    backgroundColor: colors.errorContainer,
  },
  statusPillText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 11,
    color: colors.primaryDark,
  },
  statusPillTextCanceled: {
    color: colors.onErrorContainer,
  },
  orderTitle: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 15.5,
    color: colors.onSurface,
  },
  orderMeta: {
    fontFamily: typography.fontFamily,
    fontSize: 12.5,
    color: colors.onSurfaceVariant,
  },
  orderBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: colors.surfaceContainerLow,
  },
  orderPrice: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 16,
    color: colors.onSurface,
  },
  emptyCard: {
    backgroundColor: colors.surfaceContainerLowest,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.surfaceContainerHigh,
    padding: 28,
    alignItems: 'center',
    gap: 10,
    ...elevation.shadowSm,
  },
  emptyIconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: colors.surfaceContainer,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTitle: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 17,
    color: colors.onSurface,
  },
  emptyDesc: {
    fontFamily: typography.fontFamily,
    fontSize: 13.5,
    lineHeight: 20,
    color: colors.onSurfaceVariant,
    textAlign: 'center',
  },
  errorText: {
    fontFamily: typography.fontFamily,
    fontSize: 13.5,
    color: colors.error,
    textAlign: 'center',
  },
  browseBtn: {
    marginTop: 6,
    backgroundColor: gradients.buttonBackground,
    backgroundImage: gradients.primaryCss,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 22,
    alignItems: 'center',
  },
  browseBtnText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 13,
    color: colors.white,
  },
});
