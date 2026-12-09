import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { AppFooter, type ConsumerTabName } from '../components/AppFooter';
import { AppHeader } from '../components/AppHeader';
import { CloseIcon } from '../components/Icons';
import {
  getSubCategoryKey,
  SubServiceSheet,
  type SelectedServiceItem,
} from '../components/SubServiceSheet';
import {
  getCustomerData,
  getServiceCategories,
  type AgentRecord,
  type CustomerRecord,
  type OrderRecord,
  type ServiceCategory,
  type ServiceSubCategory,
} from '../services/consumerApi';
import type { User } from '../services/firebaseAuth';
import {
  getMemoryCachedCategories,
  getMemoryCachedCategoriesMeta,
  getMemoryCachedCustomer,
  getMemoryCachedCustomerMeta,
  hasApiDataChanged,
  isCacheStale,
  loadCachedHomeCategoriesMeta,
  loadCachedHomeCustomerMeta,
  saveCachedHomeCategories,
  saveCachedHomeCustomer,
} from '../services/homeCacheService';
import { colors, elevation } from '../theme/colors';
import { typography } from '../theme/typography';
import { AgentSelectionTab } from './tabs/AgentSelectionTab';
import { BookingReviewTab } from './tabs/BookingReviewTab';
import { HomeServicesTab } from './tabs/HomeServicesTab';
import {
  OrderProgressTab,
  type OrderFlowPhase,
} from './tabs/OrderProgressTab';
import { OrdersTab } from './tabs/OrdersTab';
import { SettingsTab } from './tabs/SettingsTab';

type Props = {
  user: User;
  /**
   * Name just entered on the profile-completion form, if any.
   */
  nameOverride?: string | null;
  /**
   * Customer record fetched from GET /api/consumers/getCustomerData.
   */
  customer?: CustomerRecord | null;
};

type ActiveOrderFlowState = {
  agent: AgentRecord;
  quantities: Record<string, number>;
  entryNote: string;
  totalPayable: number;
};

/**
 * Post-login Consumer App shell.
 * Renders the common AppHeader and AppFooter across all pages (Home, Agent
 * Selection, Review & Confirm Booking, Live Order Progress, Orders, and Settings)
 * and fetches parent & child services live from MongoDB.
 */
export function HomeScreen({
  user,
  nameOverride,
  customer: initialCustomer = null,
}: Props) {
  const initialMemoryCategories = getMemoryCachedCategories();
  const initialResolvedCustomer =
    initialCustomer ?? getMemoryCachedCustomer(user.uid);

  const [activeTab, setActiveTab] = useState<ConsumerTabName>('home');
  const [customer, setCustomer] = useState<CustomerRecord | null>(
    initialResolvedCustomer,
  );

  const [categories, setCategories] = useState<ServiceCategory[]>(
    initialMemoryCategories ?? [],
  );
  const [loadingServices, setLoadingServices] = useState(
    !(initialMemoryCategories && initialMemoryCategories.length > 0),
  );
  const [refreshingServices, setRefreshingServices] = useState(false);
  const [servicesError, setServicesError] = useState<string | null>(null);

  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(
    initialMemoryCategories?.[0]?._id ?? null,
  );
  const [sheetVisible, setSheetVisible] = useState(false);
  const [selectedMap, setSelectedMap] = useState<
    Record<string, SelectedServiceItem>
  >({});

  const [notificationsVisible, setNotificationsVisible] = useState(false);
  const [agentSelectionVisible, setAgentSelectionVisible] = useState(false);
  const [selectedAgentForReview, setSelectedAgentForReview] =
    useState<AgentRecord | null>(null);
  const [selectedAgentItems, setSelectedAgentItems] = useState<
    SelectedServiceItem[] | null
  >(null);
  const [activeOrderFlow, setActiveOrderFlow] =
    useState<ActiveOrderFlowState | null>(null);
  const [orderFlowPhase, setOrderFlowPhase] =
    useState<OrderFlowPhase>('submitting_order');
  const [latestCreatedOrder, setLatestCreatedOrder] =
    useState<OrderRecord | null>(null);

  const categoriesRef = useRef<ServiceCategory[]>(categories);
  const customerRef = useRef<CustomerRecord | null>(customer);
  categoriesRef.current = categories;
  customerRef.current = customer;

  useEffect(() => {
    if (initialCustomer) {
      if (hasApiDataChanged(customerRef.current, initialCustomer)) {
        customerRef.current = initialCustomer;
        setCustomer(initialCustomer);
      }
      saveCachedHomeCustomer(user.uid, initialCustomer);
    }
  }, [initialCustomer, user.uid]);

  const refreshCustomerFromDb = useCallback(
    async (force = false) => {
      if (!force) {
        const cachedMeta =
          getMemoryCachedCustomerMeta(user.uid) ??
          (await loadCachedHomeCustomerMeta(user.uid));
        if (cachedMeta && !isCacheStale(cachedMeta.lastFetchedAt)) {
          return;
        }
      }
      try {
        const res = await getCustomerData(user);
        if (res.data) {
          await saveCachedHomeCustomer(user.uid, res.data, Date.now());
          if (hasApiDataChanged(customerRef.current, res.data)) {
            customerRef.current = res.data;
            setCustomer(res.data);
          }
        }
      } catch {
        // Keep existing cached customer snapshot if background refresh fails.
      }
    },
    [user],
  );

  const loadServices = useCallback(
    async (isRefresh = false, force = false) => {
      if (!force) {
        const cachedMeta =
          getMemoryCachedCategoriesMeta() ??
          (await loadCachedHomeCategoriesMeta());
        if (
          cachedMeta &&
          cachedMeta.categories.length > 0 &&
          !isCacheStale(cachedMeta.lastFetchedAt)
        ) {
          if (categoriesRef.current.length === 0) {
            categoriesRef.current = cachedMeta.categories;
            setCategories(cachedMeta.categories);
            setSelectedCategoryId(
              prev => prev ?? cachedMeta.categories[0]?._id ?? null,
            );
          }
          setLoadingServices(false);
          setRefreshingServices(false);
          return;
        }
      }

      const hasCachedData = categoriesRef.current.length > 0;
      if (isRefresh && hasCachedData) {
        setRefreshingServices(true);
      } else if (!hasCachedData) {
        setLoadingServices(true);
      }
      setServicesError(null);

      try {
        const data = await getServiceCategories();
        await saveCachedHomeCategories(data, Date.now());
        if (hasApiDataChanged(categoriesRef.current, data)) {
          categoriesRef.current = data;
          setCategories(data);
          setSelectedCategoryId(prev => {
            if (prev && data.some(c => c._id === prev)) {
              return prev;
            }
            return data[0]?._id ?? null;
          });
        }
      } catch (err) {
        if (categoriesRef.current.length === 0) {
          setServicesError(
            (err as { message?: string } | null)?.message ??
              'Unable to load services from the server.',
          );
        }
      } finally {
        setLoadingServices(false);
        setRefreshingServices(false);
      }
    },
    [],
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!initialCustomer && !customerRef.current) {
        const cachedCustomerMeta = await loadCachedHomeCustomerMeta(user.uid);
        if (!cancelled && cachedCustomerMeta) {
          customerRef.current = cachedCustomerMeta.customer;
          setCustomer(cachedCustomerMeta.customer);
        }
      }
      if (!initialCustomer) {
        refreshCustomerFromDb(false);
      }

      if (categoriesRef.current.length === 0) {
        const cachedCatsMeta = await loadCachedHomeCategoriesMeta();
        if (
          !cancelled &&
          cachedCatsMeta &&
          cachedCatsMeta.categories.length > 0
        ) {
          categoriesRef.current = cachedCatsMeta.categories;
          setCategories(cachedCatsMeta.categories);
          setSelectedCategoryId(
            prev => prev ?? cachedCatsMeta.categories[0]?._id ?? null,
          );
          setLoadingServices(false);
        }
      }
      if (!cancelled) {
        loadServices(false, false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [initialCustomer, loadServices, refreshCustomerFromDb, user.uid]);

  const handleSelectCategory = useCallback(
    (category: ServiceCategory, openSheet: boolean) => {
      setSelectedCategoryId(category._id);
      if (openSheet) {
        setSheetVisible(true);
      }
    },
    [],
  );

  const handleToggleSubService = useCallback(
    (category: ServiceCategory, subCategory: ServiceSubCategory) => {
      const key = getSubCategoryKey(category._id, subCategory);
      setSelectedMap(prev => {
        const next = { ...prev };
        if (next[key]) {
          delete next[key];
        } else {
          next[key] = {
            categoryId: category._id,
            categoryName: category.name,
            subCategory,
          };
        }
        return next;
      });
    },
    [],
  );

  const handleProceed = useCallback(() => {
    setSheetVisible(false);
    setActiveTab('home');
    setActiveOrderFlow(null);
    setSelectedAgentForReview(null);
    setSelectedAgentItems(null);
    setAgentSelectionVisible(true);
  }, []);

  const handleClearSelections = useCallback(() => {
    setSelectedMap({});
  }, []);

  const activeCategory = useMemo(
    () =>
      categories.find(c => c._id === selectedCategoryId) ??
      categories[0] ??
      null,
    [categories, selectedCategoryId],
  );

  const selectedItems = useMemo(
    () => Object.values(selectedMap),
    [selectedMap],
  );

  const displayName =
    nameOverride?.trim() ||
    customer?.name?.trim() ||
    getDisplayName(user);

  const consumerPhone = customer?.mobileNumber || user.phoneNumber || '';

  const isOrderNavigationLocked =
    activeOrderFlow !== null &&
    orderFlowPhase !== 'order_created' &&
    orderFlowPhase !== 'agent_declined' &&
    orderFlowPhase !== 'request_canceled';

  const handleSelectTab = (tab: ConsumerTabName) => {
    if (isOrderNavigationLocked) {
      return;
    }
    setActiveOrderFlow(null);
    setSelectedAgentForReview(null);
    setSelectedAgentItems(null);
    setAgentSelectionVisible(false);
    setActiveTab(tab);

    if (tab === 'home') {
      loadServices(false, false);
      refreshCustomerFromDb(false);
    } else if (tab === 'settings') {
      refreshCustomerFromDb(false);
    }
  };

  return (
    <View style={styles.container}>
      {/* Common Top Header across all pages */}
      <AppHeader
        navigationDisabled={isOrderNavigationLocked}
        onPressLogo={() => handleSelectTab('home')}
        onPressNotifications={() => setNotificationsVisible(true)}
      />

      {/* Active Page Body */}
      <View style={styles.body}>
        {activeOrderFlow ? (
          <OrderProgressTab
            user={user}
            agent={activeOrderFlow.agent}
            customer={customer}
            selectedItems={selectedAgentItems ?? selectedItems}
            quantities={activeOrderFlow.quantities}
            entryNote={activeOrderFlow.entryNote}
            totalPayable={activeOrderFlow.totalPayable}
            onPhaseChange={setOrderFlowPhase}
            onBackToAgents={() => {
              setActiveOrderFlow(null);
              setSelectedAgentForReview(null);
              setSelectedAgentItems(null);
              setAgentSelectionVisible(true);
            }}
            onGoOrders={() => handleSelectTab('orders')}
            onGoHome={() => handleSelectTab('home')}
            onOrderSaved={saved => setLatestCreatedOrder(saved)}
          />
        ) : selectedAgentForReview ? (
          <BookingReviewTab
            agent={selectedAgentForReview}
            customer={customer}
            selectedItems={selectedAgentItems ?? selectedItems}
            onChangeAgent={() => {
              setSelectedAgentForReview(null);
              setSelectedAgentItems(null);
              setAgentSelectionVisible(true);
            }}
            onChangeLocation={() => {
              setSelectedAgentForReview(null);
              setSelectedAgentItems(null);
              setAgentSelectionVisible(false);
              setActiveTab('home');
            }}
            onConfirmBooking={details => {
              setActiveOrderFlow(details);
            }}
            onGoHome={() => handleSelectTab('home')}
            onGoOrders={() => handleSelectTab('orders')}
          />
        ) : agentSelectionVisible ? (
          <AgentSelectionTab
            customer={customer}
            selectedItems={selectedItems}
            onChangeServices={() => setAgentSelectionVisible(false)}
            onSelectAgent={(agent, _estimatePrice, matchedItems) => {
              setSelectedAgentForReview(agent);
              setSelectedAgentItems(
                matchedItems.length > 0 ? matchedItems : selectedItems,
              );
            }}
          />
        ) : activeTab === 'home' ? (
          <HomeServicesTab
            user={user}
            customer={customer}
            categories={categories}
            loading={loadingServices}
            refreshing={refreshingServices}
            error={servicesError}
            selectedCategoryId={selectedCategoryId}
            selectedMap={selectedMap}
            onRefresh={() => {
              loadServices(true, true);
              refreshCustomerFromDb(true);
            }}
            onSelectCategory={handleSelectCategory}
            onClearSelections={handleClearSelections}
            onProceed={handleProceed}
            onCustomerUpdated={updated => {
              customerRef.current = updated;
              setCustomer(updated);
              saveCachedHomeCustomer(user.uid, updated);
            }}
          />
        ) : activeTab === 'orders' ? (
          <OrdersTab
            customerPhone={consumerPhone}
            latestOrder={latestCreatedOrder}
            selectedItems={selectedItems}
            onBrowseServices={() => handleSelectTab('home')}
          />
        ) : (
          <SettingsTab
            user={user}
            customer={customer}
            displayName={displayName}
            onRefreshCustomer={() => refreshCustomerFromDb(true)}
            onCustomerUpdated={updated => {
              customerRef.current = updated;
              setCustomer(updated);
              saveCachedHomeCustomer(user.uid, updated);
            }}
          />
        )}
      </View>

      {/* Common Bottom Navigation Footer across all pages */}
      <AppFooter
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        ordersBadgeCount={selectedItems.length}
        navigationDisabled={isOrderNavigationLocked}
      />

      {/* Child Sub-services Bottom Sheet Modal */}
      <SubServiceSheet
        visible={sheetVisible}
        category={activeCategory}
        selectedMap={selectedMap}
        onToggleSubService={handleToggleSubService}
        onClose={() => setSheetVisible(false)}
        onProceed={handleProceed}
      />

      {/* Notifications Modal */}
      <Modal
        visible={notificationsVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setNotificationsVisible(false)}>
        <View style={styles.notifRoot}>
          <Pressable
            style={styles.notifBackdrop}
            onPress={() => setNotificationsVisible(false)}
          />
          <View style={styles.notifCard}>
            <View style={styles.notifHeader}>
              <Text style={styles.notifTitle}>Notifications</Text>
              <TouchableOpacity
                style={styles.notifCloseBtn}
                onPress={() => setNotificationsVisible(false)}>
                <CloseIcon color={colors.onSurface} size={16} />
              </TouchableOpacity>
            </View>
            <Text style={styles.notifBody}>
              You are all caught up. Dispatch alerts and gate pass updates will
              appear here when you place a booking.
            </Text>
          </View>
        </View>
      </Modal>
    </View>
  );
}

/** Picks the best available name to greet the user with. */
function getDisplayName(user: User): string {
  if (user.displayName && user.displayName.trim()) {
    return user.displayName.trim();
  }
  if (user.phoneNumber) {
    return user.phoneNumber;
  }
  if (user.email) {
    return user.email;
  }
  return 'Resident';
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  body: {
    flex: 1,
  },
  // Modals
  notifRoot: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  notifBackdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
  },
  notifCard: {
    backgroundColor: colors.white,
    borderRadius: 20,
    padding: 20,
    gap: 10,
    ...elevation.shadowLg,
  },
  notifHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  notifTitle: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 16,
    color: colors.onSurface,
  },
  notifCloseBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.surfaceContainer,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notifBody: {
    fontFamily: typography.fontFamily,
    fontSize: 13.5,
    lineHeight: 20,
    color: colors.onSurfaceVariant,
  },
});
