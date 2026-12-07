import React, { useMemo, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { AgentAvatar, toTitleCase } from '../../components/AgentAvatar';
import {
  ArrowForwardIcon,
  CheckIcon,
  ChevronDownIcon,
  LocationPinIcon,
  ShieldCheckIcon,
  StarIcon,
} from '../../components/Icons';
import {
  getSubCategoryKey,
  type SelectedServiceItem,
} from '../../components/SubServiceSheet';
import {
  getAgentDistanceAndEta,
  getSingleServiceEstimate,
  resolveMediaUrl,
  type AgentRecord,
  type CustomerRecord,
} from '../../services/consumerApi';
import { colors, elevation, gradients } from '../../theme/colors';
import { typography } from '../../theme/typography';

type Props = {
  agent: AgentRecord;
  customer: CustomerRecord | null;
  selectedItems: SelectedServiceItem[];
  onChangeAgent: () => void;
  onChangeLocation: () => void;
  onConfirmBooking: (details: {
    agent: AgentRecord;
    quantities: Record<string, number>;
    entryNote: string;
    totalPayable: number;
  }) => void;
  onGoHome: () => void;
  onGoOrders: () => void;
};

/**
 * Review & Confirm Booking screen shown after selecting an agent.
 * Uses only real DB data from the selected agent, selected services, and
 * logged-in consumer profile, sharing AppHeader/AppFooter & AgentAvatar.
 */
export function BookingReviewTab({
  agent,
  customer,
  selectedItems,
  onChangeAgent,
  onChangeLocation,
  onConfirmBooking,
  onGoHome,
  onGoOrders,
}: Props) {
  const [quantities, setQuantities] = useState<Record<string, number>>(() => {
    const initial: Record<string, number> = {};
    for (const item of selectedItems) {
      initial[getSubCategoryKey(item.categoryId, item.subCategory)] = 1;
    }
    return initial;
  });

  const [noteExpanded, setNoteExpanded] = useState(false);
  const [entryNote, setEntryNote] = useState('');
  const [bookingConfirmed, setBookingConfirmed] = useState(false);

  const displayName = useMemo(
    () => toTitleCase(agent.fullName || agent.name || 'Verified Pro'),
    [agent],
  );
  const photoUrl = useMemo(
    () => resolveMediaUrl(agent.photo || agent.avatar || agent.selfie),
    [agent],
  );
  const isVerified =
    agent.verified?.toLowerCase() === 'verified' ||
    Boolean(agent.faceVerified) ||
    agent.policeVerification?.status?.toLowerCase() === 'verified';

  const { etaMins } = useMemo(
    () => getAgentDistanceAndEta(agent, customer),
    [agent, customer],
  );

  const lineItems = useMemo(() => {
    return selectedItems.map(item => {
      const key = getSubCategoryKey(item.categoryId, item.subCategory);
      const qty = quantities[key] ?? 1;
      const unitPrice = getSingleServiceEstimate(agent, item);
      return {
        key,
        item,
        qty,
        unitPrice,
        subtotal: qty * unitPrice,
      };
    });
  }, [selectedItems, quantities, agent]);

  const visitingCharge =
    typeof agent.visitingCharges === 'number' && agent.visitingCharges > 0
      ? agent.visitingCharges
      : 0;

  const servicesSubtotal = useMemo(
    () => lineItems.reduce((sum, line) => sum + line.subtotal, 0),
    [lineItems],
  );

  const totalPayable = servicesSubtotal + visitingCharge;

  const totalQuantityCount = useMemo(
    () => lineItems.reduce((sum, line) => sum + line.qty, 0),
    [lineItems],
  );

  const { primaryAddress, secondaryAddress } = useMemo(() => {
    const full = customer?.location?.address?.trim();
    if (!full) {
      return {
        primaryAddress: 'Address not set',
        secondaryAddress: 'Tap Change to set your society / flat location',
      };
    }
    const parts = full.split(',').map(p => p.trim()).filter(Boolean);
    if (parts.length <= 1) {
      return { primaryAddress: full, secondaryAddress: '' };
    }
    return {
      primaryAddress: parts[0],
      secondaryAddress: parts.slice(1).join(', '),
    };
  }, [customer]);

  const attendingContactLabel = useMemo(() => {
    const activeSaved = customer?.savedAddresses?.find(a => a.isDefault);
    const contactName =
      customer?.location?.contactName?.trim() ||
      activeSaved?.contactName?.trim() ||
      activeSaved?.name?.trim() ||
      '';
    const contactPhone =
      customer?.location?.contactPhone?.trim() ||
      activeSaved?.contactPhone?.trim() ||
      activeSaved?.phone?.trim() ||
      '';
    if (!contactName && !contactPhone) {
      return '';
    }
    return [contactName, contactPhone].filter(Boolean).join(' • ');
  }, [customer]);

  const updateQty = (key: string, delta: number) => {
    setQuantities(prev => {
      const current = prev[key] ?? 1;
      const next = Math.max(1, Math.min(10, current + delta));
      return { ...prev, [key]: next };
    });
  };

  const handleConfirmPress = () => {
    setBookingConfirmed(true);
    onConfirmBooking({
      agent,
      quantities,
      entryNote: entryNote.trim(),
      totalPayable,
    });
  };

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      testID="booking-review-screen">
      {/* Page Title & Back link */}
      <View style={styles.titleHeader}>
        <Text style={styles.pageTitle}>Review &amp; Confirm Booking</Text>
        {!bookingConfirmed ? (
          <TouchableOpacity
            testID="review-change-agent-btn"
            onPress={onChangeAgent}
            activeOpacity={0.75}>
            <Text style={styles.changeAgentLink}>Change Agent</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {/* Live Dispatch Agent Card */}
      <View style={styles.card} testID="review-agent-card">
        <View style={styles.agentRow}>
          <View style={styles.agentLeft}>
            <AgentAvatar
              photoUrl={photoUrl}
              displayName={displayName}
              isVerified={isVerified}
              verifiedBadgeColor={colors.secondary}
            />

            <View style={styles.agentTextCol}>
              <View style={styles.agentNameRow}>
                <Text style={styles.agentName} numberOfLines={1}>
                  {displayName}
                </Text>
                <View style={styles.proPill}>
                  <Text style={styles.proPillText}>
                    {agent.role || 'Pro'}
                  </Text>
                </View>
              </View>

              <View style={styles.ratingRow}>
                <StarIcon color="#F59E0B" size={14} />
                <Text style={styles.ratingValue}>
                  {typeof agent.rating === 'number'
                    ? agent.rating.toFixed(1)
                    : 'New'}
                </Text>
                {typeof agent.tasks === 'number' ? (
                  <>
                    <Text style={styles.dotSep}>•</Text>
                    <Text style={styles.ratingMeta}>{agent.tasks} jobs</Text>
                  </>
                ) : agent.expYears ? (
                  <>
                    <Text style={styles.dotSep}>•</Text>
                    <Text style={styles.ratingMeta}>{agent.expYears} exp</Text>
                  </>
                ) : null}
              </View>
            </View>
          </View>

          <View style={styles.etaPill}>
            <View style={styles.etaDot} />
            <Text style={styles.etaText} numberOfLines={1}>
              {etaMins !== null
                ? `ETA ${etaMins} mins`
                : agent.cluster || 'On Duty'}
            </Text>
          </View>
        </View>
      </View>

      {/* Selected Service Specs & Quantity Stepper Cards */}
      {lineItems.map(line => {
        const { key, item, qty, unitPrice } = line;
        const canDecrement = qty > 1 && !bookingConfirmed;
        const canIncrement = qty < 10 && !bookingConfirmed;

        return (
          <View
            key={key}
            style={styles.card}
            testID={`review-service-card-${item.subCategory.code || item.subCategory.id}`}>
            <View style={styles.serviceTopRow}>
              <View style={styles.serviceThumb}>
                <Text style={styles.serviceThumbEmoji}>
                  {item.subCategory.icon || '🛠️'}
                </Text>
              </View>
              <View style={styles.serviceSpecCol}>
                <View style={styles.serviceTitleRow}>
                  <Text style={styles.serviceName} numberOfLines={2}>
                    {item.subCategory.name}
                  </Text>
                  <View style={styles.unitPriceWrap}>
                    <Text style={styles.unitPrice}>
                      ₹{unitPrice.toLocaleString('en-IN')}
                    </Text>
                    <Text style={styles.unitSuffix}>/ea</Text>
                  </View>
                </View>
                {item.subCategory.description ? (
                  <Text style={styles.serviceDesc} numberOfLines={2}>
                    {item.subCategory.description}
                  </Text>
                ) : null}
              </View>
            </View>

            <View style={styles.stepperDivider} />

            <View style={styles.stepperRow}>
              <View>
                <Text style={styles.stepperTitle}>Quantity</Text>
                <Text style={styles.stepperSubtitle}>
                  {item.subCategory.sla || 'Includes labor & diagnostics'}
                </Text>
              </View>

              <View style={styles.stepperTrack}>
                <TouchableOpacity
                  testID={`qty-decrement-${item.subCategory.code || item.subCategory.id}`}
                  style={[
                    styles.stepperDecBtn,
                    !canDecrement && styles.stepperBtnDisabled,
                  ]}
                  onPress={() => updateQty(key, -1)}
                  disabled={!canDecrement}
                  accessibilityLabel="Decrease quantity"
                  activeOpacity={0.8}>
                  <Text style={styles.stepperDecText}>−</Text>
                </TouchableOpacity>

                <Text
                  testID={`qty-value-${item.subCategory.code || item.subCategory.id}`}
                  style={styles.stepperValue}>
                  {qty}
                </Text>

                <TouchableOpacity
                  testID={`qty-increment-${item.subCategory.code || item.subCategory.id}`}
                  style={[
                    styles.stepperIncBtn,
                    !canIncrement && styles.stepperBtnDisabled,
                  ]}
                  onPress={() => updateQty(key, 1)}
                  disabled={!canIncrement}
                  accessibilityLabel="Increase quantity"
                  activeOpacity={0.8}>
                  <Text style={styles.stepperIncText}>+</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        );
      })}

      {/* Location & Entry Note Card */}
      <View style={styles.card}>
        <View style={styles.locationRow}>
          <View style={styles.locationIconCircle}>
            <LocationPinIcon color={colors.primaryContainer} size={20} />
          </View>
          <View style={styles.locationTextCol}>
            <View style={styles.locationLabelRow}>
              <Text style={styles.locationLabel}>SERVICE LOCATION</Text>
              {!bookingConfirmed ? (
                <TouchableOpacity onPress={onChangeLocation} activeOpacity={0.75}>
                  <Text style={styles.locationChangeText}>Change</Text>
                </TouchableOpacity>
              ) : null}
            </View>
            <Text style={styles.primaryAddr} numberOfLines={1}>
              {primaryAddress}
            </Text>
            {secondaryAddress ? (
              <Text style={styles.secondaryAddr} numberOfLines={2}>
                {secondaryAddress}
              </Text>
            ) : null}
            {attendingContactLabel ? (
              <Text style={styles.secondaryAddr} numberOfLines={1}>
                Attending: {attendingContactLabel}
              </Text>
            ) : null}
          </View>
        </View>

        {/* Collapsible Entry Note */}
        <View style={styles.noteBox}>
          <TouchableOpacity
            testID="review-note-toggle"
            style={styles.noteToggleRow}
            onPress={() => setNoteExpanded(prev => !prev)}
            activeOpacity={0.8}>
            <Text style={styles.noteToggleText} numberOfLines={1}>
              {entryNote.trim()
                ? `Note: ${entryNote.trim()}`
                : 'Add entry note for guard / agent'}
            </Text>
            <View
              style={
                noteExpanded ? styles.chevronRotated : styles.chevronNormal
              }>
              <ChevronDownIcon color={colors.outline} size={16} />
            </View>
          </TouchableOpacity>

          {noteExpanded ? (
            <TextInput
              testID="review-note-input"
              style={styles.noteInput}
              placeholder="e.g. Ring bell 804 or leave shoes outside..."
              placeholderTextColor={colors.outline}
              value={entryNote}
              onChangeText={setEntryNote}
              editable={!bookingConfirmed}
            />
          ) : null}
        </View>
      </View>

      {/* Payment Summary Card */}
      <View style={styles.card} testID="review-payment-summary">
        <Text style={styles.summaryTitle}>Payment Summary</Text>

        <View style={styles.summaryLines}>
          {lineItems.map(line => (
            <View key={`sum-${line.key}`} style={styles.summaryLineRow}>
              <Text style={styles.summaryLineLabel} numberOfLines={1}>
                {line.item.subCategory.name} ({line.qty} × ₹
                {line.unitPrice.toLocaleString('en-IN')})
              </Text>
              <Text style={styles.summaryLineValue}>
                ₹{line.subtotal.toLocaleString('en-IN')}
              </Text>
            </View>
          ))}

          {visitingCharge > 0 ? (
            <View style={styles.summaryLineRow}>
              <Text style={styles.summaryLineLabel}>Visiting Charge</Text>
              <Text style={styles.summaryLineValue}>
                ₹{visitingCharge.toLocaleString('en-IN')}
              </Text>
            </View>
          ) : null}

          <View style={styles.summaryDivider} />

          <View style={styles.summaryLineRow}>
            <Text style={styles.totalLabel}>Total Payable</Text>
            <Text testID="review-total-payable" style={styles.totalValue}>
              ₹{totalPayable.toLocaleString('en-IN')}
            </Text>
          </View>
        </View>

        <View style={styles.trustRow}>
          <ShieldCheckIcon color={colors.secondary} size={15} />
          <Text style={styles.trustText}>
            100% Satisfaction Guaranteed • No hidden charges
          </Text>
        </View>
      </View>

      {/* Checkout Action Container / Confirmed State */}
      {bookingConfirmed ? (
        <View style={styles.confirmedCard} testID="booking-confirmed-banner">
          <View style={styles.confirmedHeader}>
            <View style={styles.confirmedCheckCircle}>
              <CheckIcon color={colors.white} size={14} />
            </View>
            <View style={styles.confirmedTextCol}>
              <Text style={styles.confirmedTitle}>
                Booking Summary Confirmed
              </Text>
              <Text style={styles.confirmedSub}>
                {displayName}
                {agent.agentId ? ` (${agent.agentId})` : ''} • ₹
                {totalPayable.toLocaleString('en-IN')}
              </Text>
            </View>
          </View>
          <View style={styles.confirmedActions}>
            <TouchableOpacity
              style={styles.confirmedOrdersBtn}
              onPress={onGoOrders}
              activeOpacity={0.85}>
              <Text style={styles.confirmedOrdersText}>View Orders</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.confirmedHomeBtn}
              onPress={onGoHome}
              activeOpacity={0.85}>
              <Text style={styles.confirmedHomeText}>Back to Home</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        <View style={styles.checkoutBar}>
          <View style={styles.checkoutLeft}>
            <Text style={styles.checkoutCaption}>TOTAL AMOUNT</Text>
            <View style={styles.checkoutTotalRow}>
              <Text testID="checkout-total-val" style={styles.checkoutTotalVal}>
                ₹{totalPayable.toLocaleString('en-IN')}
              </Text>
              <View style={styles.taskCountBadge}>
                <Text style={styles.taskCountText}>
                  {totalQuantityCount} {totalQuantityCount === 1 ? 'item' : 'items'}
                </Text>
              </View>
            </View>
          </View>

          <TouchableOpacity
            testID="review-confirm-checkout-btn"
            style={styles.checkoutBtn}
            onPress={handleConfirmPress}
            activeOpacity={0.9}>
            <Text style={styles.checkoutBtnText} numberOfLines={1}>
              Pay &amp; Book Agent (₹{totalPayable.toLocaleString('en-IN')})
            </Text>
            <ArrowForwardIcon color={colors.white} size={18} />
          </TouchableOpacity>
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
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 28,
    gap: 12,
  },
  titleHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  pageTitle: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 22,
    color: colors.onSurface,
    letterSpacing: -0.3,
    flexShrink: 1,
  },
  changeAgentLink: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightSemibold,
    fontSize: 13,
    color: colors.primaryContainer,
  },
  card: {
    backgroundColor: colors.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.surfaceContainer,
    padding: 16,
    ...elevation.shadowSm,
  },
  // Agent Card
  agentRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  agentLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minWidth: 0,
  },
  agentTextCol: {
    flex: 1,
    minWidth: 0,
  },
  agentNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  agentName: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 17,
    color: colors.onSurface,
    flexShrink: 1,
  },
  proPill: {
    backgroundColor: colors.badgeActiveBg,
    borderWidth: 1,
    borderColor: colors.badgeActiveBorder,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  proPillText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightSemibold,
    fontSize: 11,
    color: colors.badgeActiveText,
  },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 3,
  },
  ratingValue: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightSemibold,
    fontSize: 13,
    color: colors.onSurface,
  },
  dotSep: {
    fontSize: 12,
    color: colors.outline,
  },
  ratingMeta: {
    fontFamily: typography.fontFamily,
    fontSize: 13,
    color: colors.onSurfaceVariant,
  },
  etaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.badgeActiveBg,
    borderWidth: 1,
    borderColor: colors.badgeActiveBorder,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    flexShrink: 0,
  },
  etaDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.badgeActiveText,
  },
  etaText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 11.5,
    color: colors.badgeActiveText,
  },
  // Service Spec Card
  serviceTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  serviceThumb: {
    width: 60,
    height: 60,
    borderRadius: 12,
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: colors.surfaceContainer,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  serviceThumbEmoji: {
    fontSize: 28,
  },
  serviceSpecCol: {
    flex: 1,
    minWidth: 0,
  },
  serviceTitleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  serviceName: {
    flex: 1,
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightSemibold,
    fontSize: 15.5,
    color: colors.onSurface,
    lineHeight: 21,
  },
  unitPriceWrap: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  unitPrice: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 16,
    color: colors.primaryContainer,
  },
  unitSuffix: {
    fontFamily: typography.fontFamily,
    fontSize: 12,
    color: colors.outline,
  },
  serviceDesc: {
    fontFamily: typography.fontFamily,
    fontSize: 13,
    lineHeight: 18,
    color: colors.onSurfaceVariant,
    marginTop: 4,
  },
  stepperDivider: {
    height: 1,
    backgroundColor: colors.surfaceContainer,
    marginTop: 14,
    marginBottom: 12,
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  stepperTitle: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightSemibold,
    fontSize: 13,
    color: colors.onSurface,
  },
  stepperSubtitle: {
    fontFamily: typography.fontFamily,
    fontSize: 12,
    color: colors.onSurfaceVariant,
    marginTop: 1,
  },
  stepperTrack: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.surfaceContainerLow,
    borderWidth: 1,
    borderColor: colors.surfaceContainer,
    padding: 4,
    borderRadius: 999,
  },
  stepperDecBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    ...elevation.shadowSm,
  },
  stepperDecText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 18,
    color: colors.onSurface,
    lineHeight: 20,
  },
  stepperValue: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 15,
    color: colors.onSurface,
    minWidth: 24,
    textAlign: 'center',
  },
  stepperIncBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.primaryContainer,
    alignItems: 'center',
    justifyContent: 'center',
    ...elevation.shadowSm,
  },
  stepperIncText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 18,
    color: colors.white,
    lineHeight: 20,
  },
  stepperBtnDisabled: {
    opacity: 0.4,
  },
  // Location & Note Card
  locationRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  locationIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.surfaceContainerLow,
    borderWidth: 1,
    borderColor: colors.surfaceContainer,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  locationTextCol: {
    flex: 1,
    minWidth: 0,
  },
  locationLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  locationLabel: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightSemibold,
    fontSize: 11,
    color: colors.outline,
    letterSpacing: 0.6,
  },
  locationChangeText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightSemibold,
    fontSize: 13,
    color: colors.primaryContainer,
  },
  primaryAddr: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 16,
    color: colors.onSurface,
    marginTop: 2,
  },
  secondaryAddr: {
    fontFamily: typography.fontFamily,
    fontSize: 13,
    color: colors.onSurfaceVariant,
    marginTop: 2,
  },
  noteBox: {
    marginTop: 14,
    backgroundColor: colors.surfaceContainerLow,
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: colors.surfaceContainer,
  },
  noteToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  noteToggleText: {
    flex: 1,
    fontFamily: typography.fontFamily,
    fontWeight: '500',
    fontSize: 13,
    color: colors.onSurface,
  },
  chevronNormal: {
    transform: [{ rotate: '0deg' }],
  },
  chevronRotated: {
    transform: [{ rotate: '180deg' }],
  },
  noteInput: {
    marginTop: 10,
    backgroundColor: colors.white,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontFamily: typography.fontFamily,
    fontSize: 13,
    color: colors.onSurface,
  },
  // Payment Summary
  summaryTitle: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 14,
    color: colors.onSurface,
    marginBottom: 12,
  },
  summaryLines: {
    gap: 10,
  },
  summaryLineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  summaryLineLabel: {
    flex: 1,
    fontFamily: typography.fontFamily,
    fontSize: 13,
    color: colors.onSurfaceVariant,
  },
  summaryLineValue: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightSemibold,
    fontSize: 13,
    color: colors.onSurface,
  },
  summaryDivider: {
    height: 1,
    backgroundColor: colors.surfaceContainer,
    marginVertical: 2,
  },
  totalLabel: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 16,
    color: colors.onSurface,
  },
  totalValue: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 16,
    color: colors.primaryContainer,
  },
  trustRow: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.surfaceContainer,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  trustText: {
    fontFamily: typography.fontFamily,
    fontSize: 12,
    color: colors.onSurfaceVariant,
  },
  // Checkout Bar
  checkoutBar: {
    backgroundColor: colors.white,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.surfaceContainer,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    ...elevation.shadowMd,
  },
  checkoutLeft: {
    flexShrink: 0,
  },
  checkoutCaption: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightSemibold,
    fontSize: 10.5,
    color: colors.outline,
    letterSpacing: 0.5,
  },
  checkoutTotalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  checkoutTotalVal: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 20,
    color: colors.onSurface,
  },
  taskCountBadge: {
    backgroundColor: colors.badgeActiveBg,
    borderWidth: 1,
    borderColor: colors.badgeActiveBorder,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  taskCountText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 10.5,
    color: colors.badgeActiveText,
  },
  checkoutBtn: {
    flex: 1,
    height: 48,
    borderRadius: 999,
    backgroundColor: gradients.buttonBackground,
    backgroundImage: gradients.primaryCss,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    ...elevation.shadowMd,
  },
  checkoutBtnText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightSemibold,
    fontSize: 13.5,
    color: colors.white,
    flexShrink: 1,
  },
  // Confirmed Card
  confirmedCard: {
    backgroundColor: colors.badgeActiveBg,
    borderWidth: 1,
    borderColor: colors.badgeActiveBorder,
    borderRadius: 16,
    padding: 16,
    gap: 12,
  },
  confirmedHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  confirmedCheckCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.badgeActiveText,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmedTextCol: {
    flex: 1,
  },
  confirmedTitle: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 15,
    color: colors.badgeActiveText,
  },
  confirmedSub: {
    fontFamily: typography.fontFamily,
    fontSize: 13,
    color: colors.onSurface,
    marginTop: 2,
  },
  confirmedActions: {
    flexDirection: 'row',
    gap: 10,
  },
  confirmedOrdersBtn: {
    flex: 1,
    backgroundColor: colors.badgeActiveText,
    borderRadius: 999,
    paddingVertical: 11,
    alignItems: 'center',
  },
  confirmedOrdersText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 13,
    color: colors.white,
  },
  confirmedHomeBtn: {
    flex: 1,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.badgeActiveBorder,
    borderRadius: 999,
    paddingVertical: 11,
    alignItems: 'center',
  },
  confirmedHomeText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 13,
    color: colors.badgeActiveText,
  },
});
