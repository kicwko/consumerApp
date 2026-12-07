import React, { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type {
  ServiceCategory,
  ServiceSubCategory,
} from '../services/consumerApi';
import { colors, elevation, gradients } from '../theme/colors';
import { typography } from '../theme/typography';
import { ArrowForwardIcon, CheckIcon, ClockIcon, CloseIcon } from './Icons';

export type SelectedServiceItem = {
  categoryId: string;
  categoryName: string;
  subCategory: ServiceSubCategory;
};

type Props = {
  visible: boolean;
  category: ServiceCategory | null;
  selectedMap: Record<string, SelectedServiceItem>;
  onToggleSubService: (
    category: ServiceCategory,
    subCategory: ServiceSubCategory,
  ) => void;
  onClose: () => void;
  onProceed: () => void;
};

export function getSubCategoryKey(
  categoryId: string,
  sub: ServiceSubCategory,
): string {
  return `${categoryId}::${sub.id || sub._id || sub.code || sub.name}`;
}

export function formatServicePrice(
  price?: number,
  basePrice?: string,
): string {
  if (typeof price === 'number' && Number.isFinite(price) && price > 0) {
    return `₹${price.toLocaleString('en-IN')}`;
  }
  if (basePrice && basePrice.trim()) {
    return basePrice.trim();
  }
  return 'Price on visit';
}

/**
 * Bottom-sheet modal showing all child sub-services for a tapped parent
 * category from the DB, with horizontal filter chips and sticky action footer.
 */
export function SubServiceSheet({
  visible,
  category,
  selectedMap,
  onToggleSubService,
  onClose,
  onProceed,
}: Props) {
  let insets = { top: 0, bottom: 0, left: 0, right: 0 };
  try {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    insets = useSafeAreaInsets();
  } catch {
    // Fallback for test environments without SafeAreaProvider.
  }

  const [activeFilter, setActiveFilter] = useState<string>('ALL');

  useEffect(() => {
    setActiveFilter('ALL');
  }, [category?._id, visible]);

  const subCategories = useMemo(
    () => (Array.isArray(category?.subCategories) ? category.subCategories : []),
    [category],
  );

  // Build dynamic filter chips directly from DB subcategory attributes
  const filterChips = useMemo(() => {
    const chips: Array<{ key: string; label: string; count?: number }> = [
      { key: 'ALL', label: 'All Services', count: subCategories.length },
    ];
    const seen = new Set<string>();
    for (const sub of subCategories) {
      const tier = sub.pricingTier?.trim();
      if (tier && !seen.has(`TIER:${tier}`)) {
        seen.add(`TIER:${tier}`);
      }
      if (Array.isArray(sub.skills)) {
        for (const skill of sub.skills) {
          const clean = skill.trim();
          if (clean && !seen.has(`SKILL:${clean}`) && chips.length < 6) {
            seen.add(`SKILL:${clean}`);
            chips.push({ key: `SKILL:${clean}`, label: clean });
          }
        }
      }
    }
    return chips;
  }, [subCategories]);

  const filteredSubCategories = useMemo(() => {
    if (activeFilter === 'ALL') {
      return subCategories;
    }
    if (activeFilter.startsWith('SKILL:')) {
      const skillName = activeFilter.slice(6);
      return subCategories.filter(
        sub =>
          Array.isArray(sub.skills) &&
          sub.skills.some(s => s.trim() === skillName),
      );
    }
    return subCategories;
  }, [subCategories, activeFilter]);

  const totalSelectedList = useMemo(
    () => Object.values(selectedMap),
    [selectedMap],
  );
  const totalSelectedCount = totalSelectedList.length;
  const totalSelectedPrice = useMemo(
    () =>
      totalSelectedList.reduce(
        (sum, item) => sum + (Number(item.subCategory.price) || 0),
        0,
      ),
    [totalSelectedList],
  );

  if (!category) {
    return null;
  }

  const isCategoryPaused =
    category.isActive === false ||
    category.status?.toLowerCase() === 'paused';

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}>
      <View style={styles.modalRoot}>
        <Pressable
          testID="subservice-sheet-backdrop"
          style={styles.backdrop}
          onPress={onClose}
        />

        <View
          testID="subservice-sheet-container"
          style={[
            styles.sheet,
            { paddingBottom: Math.max(insets.bottom, 16) },
          ]}>
          {/* Drag Handle */}
          <View style={styles.dragHandle} />

          {/* Sheet Header */}
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <View style={styles.categoryIconBox}>
                <Text style={styles.categoryIconText}>
                  {category.icon || '🛠️'}
                </Text>
              </View>
              <View style={styles.headerTextGroup}>
                <View style={styles.titleRow}>
                  <Text style={styles.sheetTitle} numberOfLines={1}>
                    {category.name} Services
                  </Text>
                  <View
                    style={[
                      styles.statusBadge,
                      isCategoryPaused
                        ? styles.statusBadgePaused
                        : styles.statusBadgeVerified,
                    ]}>
                    <Text
                      style={[
                        styles.statusBadgeText,
                        isCategoryPaused
                          ? styles.statusBadgePausedText
                          : styles.statusBadgeVerifiedText,
                      ]}>
                      {isCategoryPaused ? 'Paused' : 'Verified'}
                    </Text>
                  </View>
                </View>

                <View style={styles.metaRow}>
                  <View
                    style={[
                      styles.onlineDot,
                      isCategoryPaused && styles.onlineDotPaused,
                    ]}
                  />
                  {/* <Text
                    style={[
                      styles.onlineText,
                      isCategoryPaused && styles.onlineTextPaused,
                    ]}>
                    {category.fleetCount && category.fleetCount > 0
                      ? `${category.fleetCount} Pros Online`
                      : `${subCategories.length} Sub-services`}
                  </Text> */}
                  <Text style={styles.metaSep}>•</Text>
                  <Text style={styles.slaText} numberOfLines={1}>
                    {category.sla || 'Instant dispatch'}
                  </Text>
                </View>
              </View>
            </View>

            <TouchableOpacity
              testID="subservice-sheet-close"
              style={styles.closeButton}
              onPress={onClose}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityLabel="Close dialog">
              <CloseIcon color="#334155" size={18} />
            </TouchableOpacity>
          </View>

          {/* Horizontal Filter Tabs */}
          {filterChips.length > 1 ? (
            <View style={styles.filterBar}>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.filterContent}>
                {filterChips.map(chip => {
                  const isActive = activeFilter === chip.key;
                  return (
                    <TouchableOpacity
                      key={chip.key}
                      style={[
                        styles.filterChip,
                        isActive
                          ? styles.filterChipActive
                          : styles.filterChipInactive,
                      ]}
                      onPress={() => setActiveFilter(chip.key)}
                      activeOpacity={0.8}>
                      <Text
                        style={[
                          styles.filterChipText,
                          isActive
                            ? styles.filterChipTextActive
                            : styles.filterChipTextInactive,
                        ]}>
                        {chip.label}
                      </Text>
                      {chip.count !== undefined ? (
                        <View
                          style={[
                            styles.filterCountPill,
                            isActive && styles.filterCountPillActive,
                          ]}>
                          <Text
                            style={[
                              styles.filterCountText,
                              isActive && styles.filterCountTextActive,
                            ]}>
                            {chip.count}
                          </Text>
                        </View>
                      ) : null}
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </View>
          ) : null}

          {/* Child Sub-services List */}
          <ScrollView
            style={styles.listScroll}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}>
            {filteredSubCategories.length === 0 ? (
              <View style={styles.emptyBox}>
                <Text style={styles.emptyText}>
                  No child services available in this filter.
                </Text>
              </View>
            ) : (
              filteredSubCategories.map(sub => {
                const key = getSubCategoryKey(category._id, sub);
                const isSelected = Boolean(selectedMap[key]);
                const priceLabel = formatServicePrice(sub.price, sub.basePrice);

                return (
                  <TouchableOpacity
                    key={key}
                    testID={`sheet-subservice-${sub.code || sub.id || sub.name}`}
                    style={[
                      styles.subCard,
                      isSelected ? styles.subCardSelected : styles.subCardDefault,
                    ]}
                    onPress={() => onToggleSubService(category, sub)}
                    activeOpacity={0.85}>
                    <View style={styles.subCardInfo}>
                      <View style={styles.subTitleRow}>
                        <Text style={styles.subEmoji}>{sub.icon || '🛠️'}</Text>
                        <Text style={styles.subTitle} numberOfLines={2}>
                          {sub.name}
                        </Text>
                        {isSelected ? <View style={styles.selectedDot} /> : null}
                      </View>

                      {sub.description ? (
                        <Text style={styles.subDesc} numberOfLines={2}>
                          {sub.description}
                        </Text>
                      ) : null}

                      <View style={styles.subMetaRow}>
                        <Text
                          style={[
                            styles.subPrice,
                            isSelected && styles.subPriceSelected,
                          ]}>
                          {priceLabel}
                        </Text>
                        <Text style={styles.metaSep}>•</Text>
                        <View style={styles.slaChip}>
                          <ClockIcon color="#64748B" size={12} />
                          <Text style={styles.subSla}>
                            {sub.sla || category.sla || 'Instant'}
                          </Text>
                        </View>
                      </View>
                    </View>

                    <View style={styles.subActionWrap}>
                      {isSelected ? (
                        <View style={styles.selectedPill}>
                          <CheckIcon color={colors.white} size={12} />
                          <Text style={styles.selectedPillText}>Selected</Text>
                        </View>
                      ) : (
                        <View style={styles.addPill}>
                          <Text style={styles.addPillText}>+ Add</Text>
                        </View>
                      )}
                    </View>
                  </TouchableOpacity>
                );
              })
            )}
          </ScrollView>

          {/* Sticky Footer */}
          <View style={styles.footer}>
            <View style={styles.footerSummary}>
              <View style={styles.footerCountRow}>
                <View style={styles.countCircle}>
                  <Text style={styles.countCircleText}>
                    {totalSelectedCount}
                  </Text>
                </View>
                <View>
                  <Text style={styles.footerLabel}>
                    {totalSelectedCount === 1
                      ? 'Service Selected'
                      : totalSelectedCount > 1
                        ? 'Services Selected'
                        : 'Tap + Add to select'}
                  </Text>
                  {totalSelectedCount > 0 ? (
                    <Text style={styles.footerPrice}>
                      Est. ₹{totalSelectedPrice.toLocaleString('en-IN')}
                    </Text>
                  ) : null}
                </View>
              </View>
            </View>

            <TouchableOpacity
              testID="subservice-sheet-proceed"
              style={[
                styles.proceedBtn,
                totalSelectedCount === 0 && styles.proceedBtnDisabled,
              ]}
              disabled={totalSelectedCount === 0}
              onPress={onProceed}
              activeOpacity={0.9}>
              <Text style={styles.proceedBtnText}>
                Proceed to Agent Selection
              </Text>
              <ArrowForwardIcon color={colors.white} size={16} />
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalRoot: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
  },
  sheet: {
    backgroundColor: colors.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 18,
    paddingTop: 12,
    maxHeight: '85%',
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    ...elevation.shadowLg,
  },
  dragHandle: {
    width: 48,
    height: 5,
    borderRadius: 3,
    backgroundColor: '#E2E8F0',
    alignSelf: 'center',
    marginBottom: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    gap: 10,
  },
  headerLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  categoryIconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: '#EEF2FF',
    borderWidth: 1,
    borderColor: '#E0E7FF',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  categoryIconText: {
    fontSize: 22,
  },
  headerTextGroup: {
    flex: 1,
    minWidth: 0,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sheetTitle: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 17,
    color: colors.onSurface,
    flexShrink: 1,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    borderWidth: 1,
  },
  statusBadgeVerified: {
    backgroundColor: '#ECFDF5',
    borderColor: '#A7F3D0',
  },
  statusBadgePaused: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
  },
  statusBadgeText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 10,
  },
  statusBadgeVerifiedText: {
    color: colors.secondaryDark,
  },
  statusBadgePausedText: {
    color: '#B45309',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
  },
  onlineDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.secondary,
  },
  onlineDotPaused: {
    backgroundColor: '#F59E0B',
  },
  onlineText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightSemibold,
    fontSize: 12,
    color: colors.secondaryDark,
  },
  onlineTextPaused: {
    color: '#B45309',
  },
  metaSep: {
    fontSize: 10,
    color: '#CBD5E1',
  },
  slaText: {
    fontFamily: typography.fontFamily,
    fontSize: 12,
    color: '#64748B',
    flexShrink: 1,
  },
  closeButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  filterBar: {
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  filterContent: {
    gap: 8,
    paddingRight: 8,
  },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  filterChipActive: {
    backgroundColor: colors.primary,
  },
  filterChipInactive: {
    backgroundColor: '#F1F5F9',
  },
  filterChipText: {
    fontFamily: typography.fontFamily,
    fontSize: 12,
  },
  filterChipTextActive: {
    fontWeight: typography.weightSemibold,
    color: colors.white,
  },
  filterChipTextInactive: {
    fontWeight: '500',
    color: '#475569',
  },
  filterCountPill: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 999,
    backgroundColor: '#E2E8F0',
  },
  filterCountPillActive: {
    backgroundColor: 'rgba(255,255,255,0.22)',
  },
  filterCountText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 10,
    color: '#334155',
  },
  filterCountTextActive: {
    color: colors.white,
  },
  listScroll: {
    maxHeight: 360,
  },
  listContent: {
    paddingVertical: 12,
    gap: 10,
  },
  emptyBox: {
    paddingVertical: 28,
    alignItems: 'center',
  },
  emptyText: {
    fontFamily: typography.fontFamily,
    fontSize: 13,
    color: colors.onSurfaceVariant,
  },
  subCard: {
    borderRadius: 16,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  subCardSelected: {
    backgroundColor: 'rgba(238, 242, 255, 0.72)',
    borderWidth: 2,
    borderColor: colors.primary,
  },
  subCardDefault: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  subCardInfo: {
    flex: 1,
    minWidth: 0,
  },
  subTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  subEmoji: {
    fontSize: 15,
  },
  subTitle: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 13.5,
    color: colors.onSurface,
    flexShrink: 1,
  },
  selectedDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: colors.secondary,
  },
  subDesc: {
    fontFamily: typography.fontFamily,
    fontSize: 12,
    lineHeight: 17,
    color: '#64748B',
    marginTop: 4,
  },
  subMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 8,
  },
  subPrice: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 12.5,
    color: colors.onSurface,
  },
  subPriceSelected: {
    color: colors.primary,
  },
  slaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  subSla: {
    fontFamily: typography.fontFamily,
    fontSize: 11.5,
    color: '#64748B',
    fontWeight: '500',
  },
  subActionWrap: {
    flexShrink: 0,
  },
  selectedPill: {
    backgroundColor: colors.secondaryDark,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  selectedPillText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 12,
    color: colors.white,
  },
  addPill: {
    borderWidth: 1,
    borderColor: '#C7D2FE',
    backgroundColor: colors.white,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  addPillText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 12,
    color: colors.primary,
  },
  footer: {
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  footerSummary: {
    flexShrink: 1,
  },
  footerCountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  countCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.secondary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countCircleText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 11,
    color: colors.onSurface,
  },
  footerLabel: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 13,
    color: colors.onSurface,
  },
  footerPrice: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightSemibold,
    fontSize: 11,
    color: colors.primary,
  },
  proceedBtn: {
    flex: 1,
    maxWidth: 220,
    backgroundColor: gradients.buttonBackground,
    backgroundImage: gradients.primaryCss,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    ...elevation.shadowMd,
  },
  proceedBtnDisabled: {
    opacity: 0.45,
  },
  proceedBtnText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 12.5,
    color: colors.white,
  },
});
