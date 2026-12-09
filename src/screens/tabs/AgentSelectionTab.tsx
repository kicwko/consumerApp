import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { AgentAvatar, toTitleCase } from '../../components/AgentAvatar';
import {
  CheckIcon,
  ChevronRightIcon,
  ClockIcon,
  ShieldCheckIcon,
  StarIcon,
} from '../../components/Icons';
import { NearbyAgentsMap } from '../../components/NearbyAgentsMap';
import type { SelectedServiceItem } from '../../components/SubServiceSheet';
import {
  getAgentDistanceAndEta,
  getAgents,
  getAgentServiceEstimate,
  getAgentServiceMatch,
  isAgentActiveAndOnDuty,
  resolveMediaUrl,
  type AgentRecord,
  type CustomerRecord,
} from '../../services/consumerApi';
import { colors, elevation, gradients } from '../../theme/colors';
import { typography } from '../../theme/typography';

type SortMode = 'fastest' | 'rated';

type Props = {
  customer: CustomerRecord | null;
  selectedItems: SelectedServiceItem[];
  onChangeServices: () => void;
  onSelectAgent?: (
    agent: AgentRecord,
    estimatePrice: number,
    matchedItems: SelectedServiceItem[],
  ) => void;
};

type EnrichedAgent = {
  agent: AgentRecord;
  displayName: string;
  firstName: string;
  photoUrl: string | null;
  distanceKm: number | null;
  etaMins: number | null;
  estimatePrice: number;
  matchedItems: SelectedServiceItem[];
  isFullMatch: boolean;
  isPartialMatch: boolean;
  isVerified: boolean;
  isPoliceVerified: boolean;
};

/**
 * Agent Selection view shown when the user clicks Proceed.
 * Fetches all agents live from DB via GET /api/users and shows Active,
 * On-Duty agents providing all or partial selected services.
 */
export function AgentSelectionTab({
  customer,
  selectedItems,
  onChangeServices,
  onSelectAgent,
}: Props) {
  const [agents, setAgents] = useState<AgentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sortMode, setSortMode] = useState<SortMode>('fastest');
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);
  const [dispatchingAgentId, setDispatchingAgentId] = useState<string | null>(
    null,
  );

  const loadAgents = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);

    try {
      const allUsers = await getAgents();
      setAgents(allUsers);
    } catch (err) {
      setError(
        (err as { message?: string } | null)?.message ??
        'Unable to load available agents from the database.',
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadAgents(false);
  }, [loadAgents]);

  const matchingAgents = useMemo<EnrichedAgent[]>(() => {
    const result: EnrichedAgent[] = [];
    for (const agent of agents) {
      if (!isAgentActiveAndOnDuty(agent)) {
        continue;
      }
      const match = getAgentServiceMatch(agent, selectedItems);
      if (!match.matchesAny) {
        continue;
      }

      const rawName = agent.fullName || agent.name || 'Verified Pro';
      const displayName = toTitleCase(rawName);
      const firstName = displayName.split(/\s+/)[0] || displayName;
      const { distanceKm, etaMins } = getAgentDistanceAndEta(agent, customer);

      const photoUrl = resolveMediaUrl(
        agent.photo || agent.avatar || agent.selfie,
      );
      const estimatePrice = getAgentServiceEstimate(agent, match.matchedItems);
      const isPoliceVerified =
        agent.policeVerification?.status?.toLowerCase() === 'verified';
      const isVerified =
        agent.verified?.toLowerCase() === 'verified' ||
        Boolean(agent.faceVerified) ||
        isPoliceVerified;

      result.push({
        agent,
        displayName,
        firstName,
        photoUrl,
        distanceKm,
        etaMins,
        estimatePrice,
        matchedItems: match.matchedItems,
        isFullMatch: match.isFullMatch,
        isPartialMatch: match.isPartialMatch,
        isVerified,
        isPoliceVerified,
      });
    }
    return result;
  }, [agents, selectedItems, customer]);

  const sortedAgents = useMemo(() => {
    const copy = [...matchingAgents];
    copy.sort((a, b) => {
      // Keep full-service matches ranked above partial-service matches
      if (a.isFullMatch !== b.isFullMatch) {
        return a.isFullMatch ? -1 : 1;
      }
      if (sortMode === 'rated') {
        const ratingDiff = (b.agent.rating ?? 0) - (a.agent.rating ?? 0);
        if (ratingDiff !== 0) {
          return ratingDiff;
        }
        return (b.agent.reviews ?? 0) - (a.agent.reviews ?? 0);
      }
      if (a.distanceKm !== null && b.distanceKm !== null) {
        return a.distanceKm - b.distanceKm;
      }
      if (a.distanceKm !== null) {
        return -1;
      }
      if (b.distanceKm !== null) {
        return 1;
      }
      return (b.agent.rating ?? 0) - (a.agent.rating ?? 0);
    });
    return copy;
  }, [matchingAgents, sortMode]);

  const totalEstimate = useMemo(
    () =>
      selectedItems.reduce(
        (sum, item) => sum + (Number(item.subCategory.price) || 0),
        0,
      ),
    [selectedItems],
  );

  const primaryCategoryLabel = useMemo(() => {
    const uniqueCats = Array.from(
      new Set(selectedItems.map(i => i.categoryName).filter(Boolean)),
    );
    if (uniqueCats.length === 1) {
      return `${uniqueCats[0]}s`;
    }
    return 'Professionals';
  }, [selectedItems]);

  const selectedPillTitle = useMemo(() => {
    if (selectedItems.length === 0) {
      return 'All Services';
    }
    if (selectedItems.length === 1) {
      return selectedItems[0].subCategory.name;
    }
    return `${selectedItems[0].subCategory.name} +${selectedItems.length - 1}`;
  }, [selectedItems]);

  const shortCustomerLabel = useMemo(() => {
    const addr = customer?.location?.address?.trim();
    if (!addr) {
      return 'You';
    }
    const firstPart = addr.split(',')[0]?.trim();
    return firstPart ? `You • ${firstPart}` : 'You';
  }, [customer]);

  const handleSelectAgentPress = (item: EnrichedAgent) => {
    const id = item.agent._id;
    setDispatchingAgentId(id);
    setSelectedAgentId(id);
    setDispatchingAgentId(null);
    onSelectAgent?.(item.agent, item.estimatePrice, item.matchedItems);
  };

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => loadAgents(true)}
          colors={[colors.primary]}
          tintColor={colors.primary}
        />
      }>
      {/* Selected Service Pill + Change Button */}
      <View style={styles.topPillRow}>
        <View style={styles.servicePill}>
          <Text style={styles.servicePillEmoji}>
            {selectedItems[0]?.subCategory.icon || '⚡'}
          </Text>
          <Text style={styles.servicePillTitle} numberOfLines={1}>
            {selectedPillTitle}
          </Text>
          <Text style={styles.dotSep}>•</Text>
          <Text style={styles.servicePillPrice}>
            ₹{totalEstimate.toLocaleString('en-IN')}
          </Text>
        </View>

        <TouchableOpacity
          testID="agent-change-services-btn"
          onPress={onChangeServices}
          activeOpacity={0.75}>
          <Text style={styles.changeBtnText}>Change</Text>
        </TouchableOpacity>
      </View>

      {/* Nearby Agents Live Map */}
      <NearbyAgentsMap
        customer={customer}
        shortCustomerLabel={shortCustomerLabel}
        agents={sortedAgents}
        selectedAgentId={selectedAgentId}
        onSelectMapAgent={agentId => setSelectedAgentId(agentId)}
        onRefresh={() => loadAgents(true)}
        refreshing={refreshing}
      />

      {/* Header & Sort Filter Toggle */}
      <View style={styles.listHeader}>
        <View style={styles.listTitleCol}>
          <Text style={styles.listTitle}>
            Available {primaryCategoryLabel}
          </Text>
          <Text style={styles.listSubtitle}>
            Active, on-duty &amp; verified for your selection
          </Text>
        </View>

        <View style={styles.sortTrack}>
          <TouchableOpacity
            testID="agent-sort-fastest"
            style={[
              styles.sortBtn,
              sortMode === 'fastest' && styles.sortBtnActive,
            ]}
            onPress={() => setSortMode('fastest')}
            activeOpacity={0.85}>
            <Text
              style={[
                styles.sortBtnText,
                sortMode === 'fastest'
                  ? styles.sortBtnTextActive
                  : styles.sortBtnTextInactive,
              ]}>
              Fastest Arrival
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            testID="agent-sort-rated"
            style={[
              styles.sortBtn,
              sortMode === 'rated' && styles.sortBtnActive,
            ]}
            onPress={() => setSortMode('rated')}
            activeOpacity={0.85}>
            <Text
              style={[
                styles.sortBtnText,
                sortMode === 'rated'
                  ? styles.sortBtnTextActive
                  : styles.sortBtnTextInactive,
              ]}>
              Top Rated
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Agents List / Loading / Error / Empty */}
      {loading ? (
        <View style={styles.stateCard} testID="agents-loading">
          <ActivityIndicator color={colors.primary} size="large" />
          <Text style={styles.stateTitle}>
            Finding active, on-duty professionals...
          </Text>
          <Text style={styles.stateSubtitle}>
            Matching your selected services against live database availability
          </Text>
        </View>
      ) : error ? (
        <View style={styles.stateCard} testID="agents-error">
          <Text style={styles.errorTitle}>Could not load agents</Text>
          <Text style={styles.stateSubtitle}>{error}</Text>
          <TouchableOpacity
            style={styles.retryBtn}
            onPress={() => loadAgents(false)}
            activeOpacity={0.85}>
            <Text style={styles.retryBtnText}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : sortedAgents.length === 0 ? (
        <View style={styles.stateCard} testID="agents-empty">
          <Text style={styles.stateTitle}>
            No matching active &amp; on-duty agents
          </Text>
          <Text style={styles.stateSubtitle}>
            No agents in the database are currently both Active and On Duty for
            all selected services.
          </Text>
          <View style={styles.emptyActions}>
            <TouchableOpacity
              style={styles.secondaryActionBtn}
              onPress={() => loadAgents(true)}
              activeOpacity={0.85}>
              <Text style={styles.secondaryActionText}>Refresh</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.retryBtn}
              onPress={onChangeServices}
              activeOpacity={0.85}>
              <Text style={styles.retryBtnText}>Change Services</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        <View style={styles.cardsStack}>
          {sortedAgents.map((item, idx) => {
            const { agent } = item;
            const isSelected = selectedAgentId === agent._id;
            const isDispatching = dispatchingAgentId === agent._id;
            const isFastestBadge = idx === 0 && sortMode === 'fastest';
            const arrivalLabel =
              item.etaMins !== null && item.distanceKm !== null
                ? `~${item.etaMins} min • ${item.distanceKm.toFixed(1)} km`
                : agent.cluster
                  ? `${agent.cluster} • On Duty`
                  : 'Active & On Duty';

            return (
              <View
                key={agent._id}
                testID={`agent-card-${agent.agentId || agent._id}`}
                style={[
                  styles.agentCard,
                  isSelected && styles.agentCardSelected,
                ]}>
                <View style={styles.cardTopRow}>
                  <AgentAvatar
                    photoUrl={item.photoUrl}
                    displayName={item.displayName}
                    isVerified={item.isVerified}
                    size={44}
                  />

                  <View style={styles.agentInfoCol}>
                    <View style={styles.nameRow}>
                      <Text style={styles.agentName} numberOfLines={1}>
                        {item.displayName}
                      </Text>
                      {agent.role || agent.service ? (
                        <View style={styles.roleBadge}>
                          <Text style={styles.roleBadgeText} numberOfLines={1}>
                            {agent.role || agent.service}
                          </Text>
                        </View>
                      ) : null}
                    </View>

                    <View style={styles.ratingRow}>
                      <StarIcon color="#FF9900" size={12} />
                      <Text style={styles.ratingValue}>
                        {typeof agent.rating === 'number'
                          ? agent.rating.toFixed(1)
                          : 'New'}
                      </Text>
                      {typeof agent.reviews === 'number' ? (
                        <Text style={styles.ratingMeta}>
                          ({agent.reviews})
                        </Text>
                      ) : null}
                      {agent.expYears ? (
                        <>
                          <Text style={styles.dotSep}>•</Text>
                          <Text style={styles.ratingMeta}>
                            {agent.expYears} exp
                          </Text>
                        </>
                      ) : null}
                      {typeof agent.tasks === 'number' ? (
                        <>
                          <Text style={styles.dotSep}>•</Text>
                          <Text style={styles.ratingMeta}>
                            {agent.tasks} tasks
                          </Text>
                        </>
                      ) : null}
                    </View>

                    {item.isPartialMatch ? (
                      <Text style={styles.partialScopeText} numberOfLines={1}>
                        Covers:{' '}
                        {item.matchedItems
                          .map(m => m.subCategory.name)
                          .join(', ')}
                      </Text>
                    ) : null}
                  </View>

                  <View style={styles.priceCol}>
                    <Text style={styles.estimatePrice}>
                      ₹{item.estimatePrice.toLocaleString('en-IN')}
                    </Text>
                    <Text style={styles.estimateSuffix}>
                      {item.isPartialMatch
                        ? `${item.matchedItems.length} of ${selectedItems.length} services`
                        : selectedItems.length === 1
                          ? 'base rate'
                          : `${selectedItems.length} services`}
                    </Text>
                  </View>
                </View>

                <View style={styles.cardBottomRow}>
                  <View style={styles.statusTagsRow}>
                    <View style={styles.arrivalPill}>
                      {item.etaMins !== null ? (
                        <ClockIcon color={colors.secondaryDark} size={11} />
                      ) : (
                        <View style={styles.onDutyDot} />
                      )}
                      <Text style={styles.arrivalPillText} numberOfLines={1}>
                        {arrivalLabel}
                        {item.isPoliceVerified ? ' • Police verified' : ''}
                      </Text>
                    </View>

                    {item.isPartialMatch ? (
                      <View
                        style={styles.partialBadge}
                        testID={`agent-partial-badge-${agent.agentId || agent._id}`}>
                        <Text style={styles.partialBadgeText}>
                          Partial services available
                        </Text>
                      </View>
                    ) : null}

                    {isFastestBadge ? (
                      <View style={styles.fastestBadge}>
                        <Text style={styles.fastestBadgeText}>⚡ Fastest</Text>
                      </View>
                    ) : null}
                  </View>

                  <TouchableOpacity
                    testID={`select-agent-btn-${agent.agentId || agent._id}`}
                    style={[
                      styles.selectBtn,
                      isSelected && styles.selectBtnConfirmed,
                    ]}
                    onPress={() => handleSelectAgentPress(item)}
                    disabled={isDispatching}
                    activeOpacity={0.9}>
                    {isDispatching ? (
                      <ActivityIndicator color={colors.white} size="small" />
                    ) : isSelected ? (
                      <>
                        <CheckIcon color={colors.white} size={12} />
                        <Text style={styles.selectBtnText}>Selected</Text>
                      </>
                    ) : (
                      <>
                        <Text style={styles.selectBtnText}>Select Agent</Text>
                        <ChevronRightIcon color={colors.white} size={13} />
                      </>
                    )}
                  </TouchableOpacity>
                </View>
              </View>
            );
          })}
        </View>
      )}

      {/* Kweecko Verified Assurance Card */}
      <View style={styles.assuranceCard}>
        <View style={styles.assuranceIconBox}>
          <ShieldCheckIcon color={colors.primary} size={20} />
        </View>
        <View style={styles.assuranceTextCol}>
          <Text style={styles.assuranceTitle}>Kweecko Verified Assurance</Text>
          <Text style={styles.assuranceBody}>
            Police checked background.
          </Text>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  content: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 28,
    gap: 12,
  },
  // Top Service Pill Row
  topPillRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  servicePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.surfaceContainerLow,
    borderWidth: 1,
    borderColor: colors.surfaceContainer,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    maxWidth: '82%',
    ...elevation.shadowSm,
  },
  servicePillEmoji: {
    fontSize: 15,
  },
  servicePillTitle: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightSemibold,
    fontSize: 12.5,
    color: colors.onSurface,
    flexShrink: 1,
  },
  dotSep: {
    fontSize: 10,
    color: colors.outlineVariant,
  },
  servicePillPrice: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 12.5,
    color: colors.primary,
  },
  changeBtnText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 12,
    color: colors.primary,
  },
  // List Header + Sort
  listHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 2,
  },
  listTitleCol: {
    flex: 1,
    minWidth: 0,
  },
  listTitle: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 18,
    color: colors.onSurface,
    letterSpacing: -0.2,
  },
  listSubtitle: {
    fontFamily: typography.fontFamily,
    fontSize: 12,
    color: colors.onSurfaceVariant,
    marginTop: 1,
  },
  sortTrack: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceContainerLow,
    borderWidth: 1,
    borderColor: colors.surfaceContainer,
    borderRadius: 999,
    padding: 3,
    gap: 2,
    flexShrink: 0,
  },
  sortBtn: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 999,
  },
  sortBtnActive: {
    backgroundColor: colors.surfaceContainerLowest,
    ...elevation.shadowSm,
  },
  sortBtnText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 10.5,
  },
  sortBtnTextActive: {
    color: colors.onSurface,
  },
  sortBtnTextInactive: {
    color: colors.onSurfaceVariant,
  },
  // States
  stateCard: {
    backgroundColor: colors.surfaceContainerLowest,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.surfaceContainer,
    padding: 24,
    alignItems: 'center',
    gap: 8,
    ...elevation.shadowSm,
  },
  stateTitle: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 15,
    color: colors.onSurface,
    textAlign: 'center',
  },
  errorTitle: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 15,
    color: colors.error,
  },
  stateSubtitle: {
    fontFamily: typography.fontFamily,
    fontSize: 13,
    lineHeight: 19,
    color: colors.onSurfaceVariant,
    textAlign: 'center',
  },
  emptyActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 6,
  },
  retryBtn: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: gradients.buttonBackground,
    backgroundImage: gradients.primaryCss,
  },
  retryBtnText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 12.5,
    color: colors.white,
  },
  secondaryActionBtn: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.primary,
    backgroundColor: colors.surfaceContainerLowest,
  },
  secondaryActionText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 12.5,
    color: colors.primary,
  },
  // Agent Cards
  cardsStack: {
    gap: 9,
  },
  agentCard: {
    backgroundColor: colors.surfaceContainerLowest,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderWidth: 1,
    borderColor: colors.surfaceContainer,
    ...elevation.shadowSm,
  },
  agentCardSelected: {
    borderWidth: 2,
    borderColor: colors.secondaryDark,
    backgroundColor: '#FAFFFD',
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  agentInfoCol: {
    flex: 1,
    minWidth: 0,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  agentName: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 15,
    color: colors.onSurface,
    flexShrink: 1,
  },
  roleBadge: {
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 999,
    backgroundColor: colors.surfaceContainer,
    flexShrink: 0,
  },
  roleBadgeText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 9.5,
    color: colors.primary,
  },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 4,
    marginTop: 3,
  },
  ratingValue: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightSemibold,
    fontSize: 11.5,
    color: colors.onSurface,
  },
  ratingMeta: {
    fontFamily: typography.fontFamily,
    fontSize: 11.5,
    color: colors.onSurfaceVariant,
  },
  partialScopeText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightSemibold,
    fontSize: 11,
    color: colors.tertiary,
    marginTop: 3,
  },
  priceCol: {
    alignItems: 'flex-end',
    flexShrink: 0,
    paddingLeft: 4,
  },
  estimatePrice: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 17,
    lineHeight: 20,
    color: colors.onSurface,
  },
  estimateSuffix: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightSemibold,
    fontSize: 10,
    color: colors.outline,
    marginTop: 1,
  },
  cardBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 9,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: colors.surfaceContainer,
  },
  statusTagsRow: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  arrivalPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.surfaceContainerLow,
    borderWidth: 1,
    borderColor: colors.surfaceContainer,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    maxWidth: '100%',
  },
  onDutyDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.secondary,
  },
  arrivalPillText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightSemibold,
    fontSize: 10.5,
    color: colors.secondaryDark,
    flexShrink: 1,
  },
  fastestBadge: {
    backgroundColor: colors.primaryFixed,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 999,
  },
  fastestBadgeText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 10,
    color: colors.primaryDark,
  },
  partialBadge: {
    backgroundColor: '#FFF4E5',
    borderWidth: 1,
    borderColor: '#F59E0B',
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: 999,
  },
  partialBadgeText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 10,
    color: '#92400E',
  },
  selectBtn: {
    backgroundColor: gradients.buttonBackground,
    backgroundImage: gradients.primaryCss,
    borderRadius: 999,
    paddingHorizontal: 13,
    paddingVertical: 7,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flexShrink: 0,
    ...elevation.shadowSm,
  },
  selectBtnConfirmed: {
    backgroundColor: colors.secondaryDark,
    backgroundImage: undefined,
  },
  selectBtnText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightSemibold,
    fontSize: 12,
    color: colors.white,
  },
  // Assurance Card
  assuranceCard: {
    backgroundColor: colors.surfaceContainerLow,
    borderWidth: 1,
    borderColor: colors.surfaceContainer,
    borderRadius: 16,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 2,
  },
  assuranceIconBox: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(79, 70, 229, 0.10)',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  assuranceTextCol: {
    flex: 1,
  },
  assuranceTitle: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightSemibold,
    fontSize: 13.5,
    color: colors.onSurface,
  },
  assuranceBody: {
    fontFamily: typography.fontFamily,
    fontSize: 12.5,
    lineHeight: 18,
    color: colors.onSurfaceVariant,
    marginTop: 2,
  },
});
