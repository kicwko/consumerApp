import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { AgentAvatar, toTitleCase } from '../../components/AgentAvatar';
import { GradientButton } from '../../components/GradientButton';
import {
  CheckIcon,
  CloseIcon,
  LockIcon,
  OrdersIcon,
  SupportIcon,
} from '../../components/Icons';
import type { SelectedServiceItem } from '../../components/SubServiceSheet';
import {
  createOrder,
  getAgentDistanceAndEta,
  getOrderById,
  normalizeMobileNumber,
  resolveMediaUrl,
  updateConsumerOrder,
  type AgentRecord,
  type CustomerRecord,
  type OrderRecord,
} from '../../services/consumerApi';
import type { User } from '../../services/firebaseAuth';
import { colors, elevation, gradients } from '../../theme/colors';
import { typography } from '../../theme/typography';

export type OrderFlowPhase =
  | 'submitting_order'
  | 'awaiting_agent'
  | 'agent_declined'
  | 'request_canceled'
  | 'awaiting_payment'
  | 'confirming_payment'
  | 'creating_final_order'
  | 'order_created'
  | 'error';

type Props = {
  user: User;
  agent: AgentRecord;
  customer: CustomerRecord | null;
  selectedItems: SelectedServiceItem[];
  quantities: Record<string, number>;
  entryNote: string;
  totalPayable: number;
  /** Optional pre-existing order (when opened from Orders tab). */
  existingOrder?: OrderRecord | null;
  onBackToAgents: () => void;
  onGoOrders: () => void;
  onGoHome: () => void;
  onOrderSaved?: (order: OrderRecord) => void;
  onPhaseChange?: (phase: OrderFlowPhase) => void;
};

const PAYMENT_TIMER_SECONDS = 10;
export const AGENT_CANCEL_UNLOCK_SECONDS = 60;
const AGENT_POLL_INTERVAL_MS = 3000;

function getInitialCancelCountdown(existing?: OrderRecord | null): number {
  if (!existing?.createdAt) {
    return AGENT_CANCEL_UNLOCK_SECONDS;
  }
  const createdMs = Date.parse(existing.createdAt);
  if (!Number.isFinite(createdMs)) {
    return AGENT_CANCEL_UNLOCK_SECONDS;
  }
  const elapsedSecs = Math.floor((Date.now() - createdMs) / 1000);
  if (elapsedSecs < 0) {
    return AGENT_CANCEL_UNLOCK_SECONDS;
  }
  return Math.max(0, AGENT_CANCEL_UNLOCK_SECONDS - elapsedSecs);
}

function isAcceptedOrderStatus(status?: string): boolean {
  const s = (status || '').trim().toLowerCase();
  return (
    s === 'accepted' ||
    s === 'in transit' ||
    s === 'in progress' ||
    s === 'done by agent' ||
    s === 'done' ||
    s === 'completed'
  );
}

function isCanceledOrderStatus(status?: string): boolean {
  const s = (status || '').trim().toLowerCase();
  return s === 'canceled' || s === 'cancelled';
}

/**
 * Live 3-step Order Creation, Agent Acceptance, 10-second Payment Confirmation,
 * and In-Transit Dispatch tracker page sharing common AppHeader & AppFooter.
 */
export function OrderProgressTab({
  user,
  agent,
  customer,
  selectedItems,
  quantities,
  entryNote,
  totalPayable,
  existingOrder = null,
  onBackToAgents,
  onGoOrders,
  onGoHome,
  onOrderSaved,
  onPhaseChange,
}: Props) {
  const [order, setOrder] = useState<OrderRecord | null>(existingOrder);
  const [phase, setPhase] = useState<OrderFlowPhase>(() => {
    if (!existingOrder) {
      return 'submitting_order';
    }
    if (isCanceledOrderStatus(existingOrder.status)) {
      return 'agent_declined';
    }
    if (
      existingOrder.paymentStatus?.toLowerCase() === 'completed' ||
      existingOrder.paymentStatus?.toLowerCase() === 'paid'
    ) {
      return 'order_created';
    }
    if (isAcceptedOrderStatus(existingOrder.status)) {
      return 'awaiting_payment';
    }
    return 'awaiting_agent';
  });
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number>(PAYMENT_TIMER_SECONDS);
  const [cancelUnlockSecondsLeft, setCancelUnlockSecondsLeft] = useState<number>(
    () => getInitialCancelCountdown(existingOrder),
  );
  const [cancelingRequest, setCancelingRequest] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  const hasInitiatedCreateRef = useRef(Boolean(existingOrder));
  const hasFinalizedPaymentRef = useRef(false);

  // Disable hardware back button while on the Order Process step page
  useEffect(() => {
    if (typeof BackHandler?.addEventListener !== 'function') {
      return;
    }
    const sub = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => sub.remove();
  }, []);

  useEffect(() => {
    onPhaseChange?.(phase);
  }, [phase, onPhaseChange]);

  const agentDisplayName = useMemo(
    () => toTitleCase(agent.fullName || agent.name || order?.agentName || 'Verified Pro'),
    [agent, order],
  );
  const agentPhotoUrl = useMemo(
    () => resolveMediaUrl(agent.photo || agent.avatar || agent.selfie),
    [agent],
  );
  const isAgentVerified =
    agent.verified?.toLowerCase() === 'verified' ||
    Boolean(agent.faceVerified) ||
    agent.policeVerification?.status?.toLowerCase() === 'verified';

  const { etaMins } = useMemo(
    () => getAgentDistanceAndEta(agent, customer),
    [agent, customer],
  );

  const submitInitialOrder = useCallback(async () => {
    setErrorMessage(null);
    setPhase('submitting_order');

    const customerName =
      customer?.name?.trim() || user.displayName?.trim() || 'Resident';
    const customerPhone = normalizeMobileNumber(
      customer?.mobileNumber || user.phoneNumber || '',
    );
    const customerEmail = (customer?.email || user.email || '').trim();
    const serviceAddress =
      customer?.location?.address?.trim() || 'Society Residential Address';
    const activeSavedAddr = customer?.savedAddresses?.find(a => a.isDefault);
    const attendingName =
      customer?.location?.contactName?.trim() ||
      activeSavedAddr?.contactName?.trim() ||
      activeSavedAddr?.name?.trim() ||
      '';
    const attendingPhone =
      customer?.location?.contactPhone?.trim() ||
      activeSavedAddr?.contactPhone?.trim() ||
      activeSavedAddr?.phone?.trim() ||
      '';
    const attendingSuffix =
      attendingName || attendingPhone
        ? ` • Attending: ${[attendingName, attendingPhone].filter(Boolean).join(' ')}`
        : '';

    if (!customerPhone) {
      setErrorMessage(
        'A verified mobile number is required on your profile to place an order.',
      );
      setPhase('error');
      return;
    }

    const categoryIds = Array.from(
      new Set(selectedItems.map(i => i.categoryId).filter(Boolean)),
    );
    const categoryNames = Array.from(
      new Set(selectedItems.map(i => i.categoryName).filter(Boolean)),
    );
    const primaryTitle =
      selectedItems.length === 1
        ? selectedItems[0].subCategory.name
        : selectedItems.length > 1
          ? `${selectedItems[0].subCategory.name} +${selectedItems.length - 1} more`
          : 'Home Service Request';

    const itemsSummary = selectedItems
      .map(item => {
        const key = `${item.categoryId}::${item.subCategory.id || item.subCategory._id || item.subCategory.code || item.subCategory.name}`;
        const qty = quantities[key] ?? 1;
        return `${item.subCategory.name} (x${qty})`;
      })
      .join(', ');

    const description = [
      itemsSummary,
      entryNote.trim() ? `Entry Note: ${entryNote.trim()}` : '',
      attendingSuffix ? attendingSuffix.replace(/^ • /, '') : '',
    ]
      .filter(Boolean)
      .join(' • ');

    try {
      const created = await createOrder({
        agentId: agent.agentId || agent._id,
        agentName: agent.fullName || agent.name || agentDisplayName,
        agentPhone: agent.phone || '',
        customer: {
          name: customerName,
          phone: customerPhone,
          email: customerEmail,
          userId: customer?._id || customer?.consumerID || user.uid,
        },
        taskCategoryIds: categoryIds.length > 0 ? categoryIds : ['GENERAL'],
        taskCategoryNames: categoryNames.length > 0 ? categoryNames : ['Service'],
        taskTitle: primaryTitle,
        taskDescription: description,
        totalPrice: totalPayable,
        paymentMethod: 'UPI',
        paymentStatus: 'Pending',
        status: 'Pending',
        location: {
          address: serviceAddress,
          cluster: agent.cluster || '',
          city: customer?.location?.city || '',
          state: customer?.location?.state || '',
          pincode: customer?.location?.pincode || '',
          latitude: customer?.location?.lat ?? null,
          longitude: customer?.location?.long ?? null,
        },
        scheduledTimeSlot:
          etaMins !== null ? `Instant (~${etaMins} mins)` : 'Instant (< 7 Mins)',
      });

      setOrder(created);
      onOrderSaved?.(created);

      if (isCanceledOrderStatus(created.status)) {
        setPhase('agent_declined');
      } else if (isAcceptedOrderStatus(created.status)) {
        setPhase('awaiting_payment');
      } else {
        setCancelError(null);
        setCancelUnlockSecondsLeft(AGENT_CANCEL_UNLOCK_SECONDS);
        setPhase('awaiting_agent');
      }
    } catch (err) {
      setErrorMessage(
        (err as { message?: string } | null)?.message ??
          'Could not create the order for this agent.',
      );
      setPhase('error');
    }
  }, [
    agent,
    agentDisplayName,
    customer,
    entryNote,
    etaMins,
    onOrderSaved,
    quantities,
    selectedItems,
    totalPayable,
    user,
  ]);

  // Step 1: Create order on mount
  useEffect(() => {
    if (!hasInitiatedCreateRef.current) {
      hasInitiatedCreateRef.current = true;
      submitInitialOrder();
    }
  }, [submitInitialOrder]);

  const checkAgentStatusOnce = useCallback(async () => {
    const orderLookupId = order?._id || order?.orderId;
    if (!orderLookupId) {
      return;
    }
    try {
      const latest = await getOrderById(orderLookupId);
      setOrder(latest);
      onOrderSaved?.(latest);

      if (isCanceledOrderStatus(latest.status)) {
        setPhase('agent_declined');
      } else if (isAcceptedOrderStatus(latest.status)) {
        setPhase('awaiting_payment');
      }
    } catch {
      // Ignore transient poll errors; next interval retries cleanly.
    }
  }, [order?._id, order?.orderId, onOrderSaved]);

  // Step 1 polling: wait until agent accepts/confirms the Pending order
  useEffect(() => {
    if (phase !== 'awaiting_agent') {
      return;
    }
    const timer = setInterval(() => {
      checkAgentStatusOnce();
    }, AGENT_POLL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [phase, checkAgentStatusOnce]);

  // Step 1 countdown: unlock Cancel Request CTA after 60 seconds without acceptance
  useEffect(() => {
    if (phase !== 'awaiting_agent') {
      return;
    }
    const timer = setInterval(() => {
      setCancelUnlockSecondsLeft(prev => {
        if (prev <= 1) {
          clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [phase]);

  const finalizeOrderAfterPayment = useCallback(async () => {
    const orderLookupId = order?._id || order?.orderId;
    if (!orderLookupId) {
      setErrorMessage('Order reference missing while finalizing payment.');
      setPhase('error');
      return;
    }

    setErrorMessage(null);
    setPhase('creating_final_order');

    try {
      const updated = await updateConsumerOrder(
        orderLookupId,
        user,
        customer,
        {
          status: 'In Transit',
          paymentStatus: 'Completed',
          paymentMethod: 'UPI',
          role: 'consumer',
        },
      );
      setOrder(updated);
      onOrderSaved?.(updated);
      setPhase('order_created');
    } catch (err) {
      setErrorMessage(
        (err as { message?: string } | null)?.message ??
          'Payment confirmed, but moving the order to In Transit failed. Tap Retry.',
      );
      setPhase('error');
    }
  }, [customer, onOrderSaved, order?._id, order?.orderId, user]);

  // Step 2: 10-second confirming payment countdown timer
  useEffect(() => {
    if (phase !== 'confirming_payment') {
      return;
    }
    hasFinalizedPaymentRef.current = false;

    const timer = setInterval(() => {
      setSecondsLeft(prev => {
        if (prev <= 1) {
          clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [phase]);

  // Trigger Step 3 when countdown reaches 0
  useEffect(() => {
    if (
      phase === 'confirming_payment' &&
      secondsLeft === 0 &&
      !hasFinalizedPaymentRef.current
    ) {
      hasFinalizedPaymentRef.current = true;
      finalizeOrderAfterPayment();
    }
  }, [phase, secondsLeft, finalizeOrderAfterPayment]);

  const handleStartPayment = () => {
    setSecondsLeft(PAYMENT_TIMER_SECONDS);
    setPhase('confirming_payment');
  };

  const handleCancelRequest = async () => {
    if (cancelUnlockSecondsLeft > 0 || cancelingRequest) {
      return;
    }
    const orderLookupId = order?._id || order?.orderId;
    if (!orderLookupId) {
      setPhase('request_canceled');
      return;
    }

    setCancelingRequest(true);
    setCancelError(null);
    try {
      const updated = await updateConsumerOrder(
        orderLookupId,
        user,
        customer,
        {
          status: 'Canceled',
          role: 'consumer',
        },
      );
      setOrder(updated);
      onOrderSaved?.(updated);
      setPhase('request_canceled');
    } catch (err) {
      setCancelError(
        (err as { message?: string } | null)?.message ??
          'Unable to cancel the request right now. Please try again.',
      );
    } finally {
      setCancelingRequest(false);
    }
  };

  const handleRequestAgain = () => {
    setCancelError(null);
    setCancelUnlockSecondsLeft(AGENT_CANCEL_UNLOCK_SECONDS);
    submitInitialOrder();
  };

  const handleRetry = () => {
    if (!order) {
      submitInitialOrder();
    } else if (
      phase === 'error' &&
      isAcceptedOrderStatus(order.status)
    ) {
      finalizeOrderAfterPayment();
    } else {
      submitInitialOrder();
    }
  };

  const step1Done =
    phase === 'awaiting_payment' ||
    phase === 'confirming_payment' ||
    phase === 'creating_final_order' ||
    phase === 'order_created';
  const step2Done =
    phase === 'creating_final_order' || phase === 'order_created';
  const step3Done = phase === 'order_created';

  const completedStepsCount =
    (step1Done ? 1 : 0) + (step2Done ? 1 : 0) + (step3Done ? 1 : 0);

  const progressRatio =
    phase === 'confirming_payment'
      ? (PAYMENT_TIMER_SECONDS - secondsLeft) / PAYMENT_TIMER_SECONDS
      : step3Done
        ? 1
        : 0.55;

  const etaSummary =
    etaMins !== null
      ? `Instant Doorstep Dispatch • ${etaMins} mins ETA`
      : order?.scheduledTimeSlot || 'Instant Doorstep Dispatch';

  const shortSociety =
    customer?.location?.address?.split(',')[0]?.trim() || 'Society Desk';

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      testID="order-progress-screen">
      {/* PART 1: Order Progress / 3-Step Creation Card */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <View style={styles.cardHeaderLeft}>
            <View style={styles.receiptIconCircle}>
              <OrdersIcon color={colors.onSecondaryContainer} size={18} />
            </View>
            <View style={styles.headerTextCol}>
              <Text style={styles.orderIdText} numberOfLines={1}>
                {order?.orderId ? `Order #${order.orderId}` : 'Creating Order...'}
              </Text>
              <Text style={styles.etaSubtext} numberOfLines={1}>
                {etaSummary}
              </Text>
            </View>
          </View>

          <View style={styles.stepPill}>
            <Text style={styles.stepPillText}>
              {completedStepsCount === 3
                ? '3 of 3 Done'
                : `${completedStepsCount} of 3 Done`}
            </Text>
          </View>
        </View>

        {/* 3-Step Vertical Flow */}
        <View style={styles.timeline}>
          <View
            style={[
              styles.timelineConnector,
              step1Done && styles.timelineConnectorActive,
            ]}
          />

          {/* Step 1: Agent Confirmation */}
          <View style={styles.stepRow} testID="order-step-1">
            <View
              style={[
                styles.stepNode,
                step1Done
                  ? styles.stepNodeDone
                  : phase === 'agent_declined' || phase === 'request_canceled'
                    ? styles.stepNodeError
                    : styles.stepNodeActive,
              ]}>
              {step1Done ? (
                <CheckIcon color={colors.white} size={14} />
              ) : phase === 'agent_declined' || phase === 'request_canceled' ? (
                <CloseIcon color={colors.white} size={14} />
              ) : (
                <ActivityIndicator color={colors.white} size="small" />
              )}
            </View>
            <View style={styles.stepContent}>
              <View style={styles.stepTitleRow}>
                <Text style={styles.stepTitle}>1. Agent Confirmation</Text>
                <Text
                  style={[
                    styles.stepStatusTag,
                    step1Done
                      ? styles.stepStatusDone
                      : phase === 'agent_declined' ||
                          phase === 'request_canceled'
                        ? styles.stepStatusError
                        : styles.stepStatusActive,
                  ]}>
                  {step1Done
                    ? 'Confirmed'
                    : phase === 'submitting_order'
                      ? 'Sending...'
                      : phase === 'request_canceled'
                        ? 'Canceled'
                        : phase === 'agent_declined'
                          ? 'Declined'
                          : 'Waiting'}
                </Text>
              </View>
              <Text style={styles.stepDesc}>
                {step1Done
                  ? `${agentDisplayName} accepted your assignment & verified the slot.`
                  : phase === 'submitting_order'
                    ? `Creating dispatch order for ${agentDisplayName}...`
                    : phase === 'request_canceled'
                      ? `Request to ${agentDisplayName} was canceled because it was not accepted in time.`
                      : phase === 'agent_declined'
                        ? `${agentDisplayName} could not take this slot. You can request again or select another agent.`
                        : `Waiting for ${agentDisplayName} to confirm & accept this order...`}
              </Text>

              {phase === 'awaiting_agent' ? (
                <View style={styles.awaitingActionsWrap}>
                  <Text style={styles.autoPollHint} testID="order-autopoll-hint">
                    {cancelUnlockSecondsLeft > 0
                      ? `Auto-checking for agent confirmation... Cancel unlocks in ${cancelUnlockSecondsLeft}s`
                      : 'Agent has not responded yet. You can cancel and try again.'}
                  </Text>

                  {cancelError ? (
                    <Text style={styles.cancelErrorText}>{cancelError}</Text>
                  ) : null}

                  <TouchableOpacity
                    testID="order-cancel-request-btn"
                    style={[
                      styles.cancelRequestBtn,
                      (cancelUnlockSecondsLeft > 0 || cancelingRequest) &&
                        styles.cancelRequestBtnDisabled,
                    ]}
                    disabled={cancelUnlockSecondsLeft > 0 || cancelingRequest}
                    onPress={handleCancelRequest}
                    activeOpacity={0.85}>
                    {cancelingRequest ? (
                      <ActivityIndicator
                        color={colors.onErrorContainer}
                        size="small"
                      />
                    ) : (
                      <Text
                        style={[
                          styles.cancelRequestBtnText,
                          cancelUnlockSecondsLeft > 0 &&
                            styles.cancelRequestBtnTextDisabled,
                        ]}>
                        {cancelUnlockSecondsLeft > 0
                          ? `Cancel Request (${cancelUnlockSecondsLeft}s)`
                          : 'Cancel Request'}
                      </Text>
                    )}
                  </TouchableOpacity>
                </View>
              ) : null}

              {phase === 'agent_declined' || phase === 'request_canceled' ? (
                <View style={styles.declinedActionsRow}>
                  <TouchableOpacity
                    testID="order-request-again-btn"
                    style={styles.retryBtn}
                    onPress={handleRequestAgain}
                    activeOpacity={0.85}>
                    <Text style={styles.retryBtnText}>Request Again</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    testID="order-pick-another-agent-btn"
                    style={styles.secondaryStepBtn}
                    onPress={onBackToAgents}
                    activeOpacity={0.85}>
                    <Text style={styles.secondaryStepBtnText}>
                      Pick Another Agent
                    </Text>
                  </TouchableOpacity>
                </View>
              ) : null}
            </View>
          </View>

          {/* Step 2: Payment Confirmation (with 10-second confirming timer) */}
          <View style={styles.stepRow} testID="order-step-2">
            <View
              style={[
                styles.stepNode,
                step2Done
                  ? styles.stepNodeDone
                  : phase === 'awaiting_payment' ||
                      phase === 'confirming_payment'
                    ? styles.stepNodeActive
                    : styles.stepNodePending,
              ]}>
              <LockIcon
                color={
                  step2Done ||
                  phase === 'awaiting_payment' ||
                  phase === 'confirming_payment'
                    ? colors.white
                    : colors.outline
                }
                size={15}
              />
            </View>
            <View style={styles.stepContent}>
              <View style={styles.stepTitleRow}>
                <Text
                  style={[
                    styles.stepTitle,
                    !step1Done && styles.stepTitleMuted,
                  ]}>
                  2. Payment Confirmation
                </Text>
                <Text
                  style={[
                    styles.stepStatusTag,
                    step2Done
                      ? styles.stepStatusDone
                      : phase === 'confirming_payment'
                        ? styles.stepStatusActive
                        : styles.stepStatusMuted,
                  ]}>
                  {step2Done
                    ? `₹${totalPayable.toLocaleString('en-IN')} Paid`
                    : phase === 'confirming_payment'
                      ? `${secondsLeft}s`
                      : phase === 'awaiting_payment'
                        ? `₹${totalPayable.toLocaleString('en-IN')} Due`
                        : 'Pending'}
                </Text>
              </View>

              <Text style={styles.stepDesc}>
                {step2Done
                  ? 'Payment confirmed and secured in Kweecko Escrow.'
                  : phase === 'confirming_payment'
                    ? `Confirming payment of ₹${totalPayable.toLocaleString('en-IN')}... (${secondsLeft}s remaining)`
                    : phase === 'awaiting_payment'
                      ? `Agent confirmed! Please pay ₹${totalPayable.toLocaleString('en-IN')} to start dispatch.`
                      : 'Unlocked automatically once the agent confirms your order.'}
              </Text>

              {phase === 'awaiting_payment' ? (
                <View style={styles.payCtaWrap}>
                  <GradientButton
                    label={`Pay ₹${totalPayable.toLocaleString('en-IN')}`}
                    rightSymbol={'\u2192'}
                    borderRadius={999}
                    onPress={handleStartPayment}
                    style={styles.payButton}
                  />
                </View>
              ) : null}

              {phase === 'confirming_payment' ? (
                <View style={styles.timerBox} testID="payment-timer-box">
                  <View style={styles.timerRow}>
                    <ActivityIndicator color={colors.primary} size="small" />
                    <Text style={styles.timerText}>
                      Confirming payment... {secondsLeft}s
                    </Text>
                  </View>
                  <View style={styles.progressTrack}>
                    <View
                      style={[
                        styles.progressFill,
                        { width: `${Math.round(progressRatio * 100)}%` },
                      ]}
                    />
                  </View>
                </View>
              ) : null}
            </View>
          </View>

          {/* Step 3: Order Creating -> Created & Moved to In Transit */}
          <View style={styles.stepRow} testID="order-step-3">
            <View
              style={[
                styles.stepNode,
                step3Done
                  ? styles.stepNodePrimaryActive
                  : phase === 'creating_final_order'
                    ? styles.stepNodeActive
                    : styles.stepNodePending,
              ]}>
              {step3Done ? (
                <CheckIcon color={colors.white} size={14} />
              ) : phase === 'creating_final_order' ? (
                <ActivityIndicator color={colors.white} size="small" />
              ) : (
                <Text style={styles.stepNumMuted}>3</Text>
              )}
            </View>
            <View style={styles.stepContent}>
              <View style={styles.stepTitleRow}>
                <Text
                  style={[
                    styles.stepTitle,
                    step3Done
                      ? styles.stepTitlePrimary
                      : !step2Done && styles.stepTitleMuted,
                  ]}>
                  {phase === 'creating_final_order'
                    ? '3. Order is Creating...'
                    : step3Done
                      ? '3. Order Created & Dispatched'
                      : '3. Order Creation & Dispatch'}
                </Text>
                {step3Done ? (
                  <View style={styles.activeBadge}>
                    <Text style={styles.activeBadgeText}>IN TRANSIT</Text>
                  </View>
                ) : null}
              </View>

              <Text style={styles.stepDesc}>
                {phase === 'creating_final_order'
                  ? 'Finalizing payment and moving order status to In Transit...'
                  : step3Done
                    ? `Order has been created! ${agentDisplayName} is now In Transit to your gate.`
                    : 'Order will be finalized and moved to In Transit after payment.'}
              </Text>

              {step3Done ? (
                <View style={styles.progressTrack}>
                  <View style={[styles.progressFill, styles.progressFillFull]} />
                </View>
              ) : null}
            </View>
          </View>
        </View>

        {phase === 'error' && errorMessage ? (
          <View style={styles.errorBox} testID="order-progress-error">
            <Text style={styles.errorText}>{errorMessage}</Text>
            <TouchableOpacity
              style={styles.retryBtn}
              onPress={handleRetry}
              activeOpacity={0.85}>
              <Text style={styles.retryBtnText}>Retry</Text>
            </TouchableOpacity>
          </View>
        ) : null}
      </View>

      {/* PART 2: Assigned Agent Summary Card */}
      <View style={styles.card}>
        <Text style={styles.sectionLabel}>ASSIGNED AGENT</Text>
        <View style={styles.agentRow}>
          <AgentAvatar
            photoUrl={agentPhotoUrl}
            displayName={agentDisplayName}
            isVerified={isAgentVerified}
            size={50}
            verifiedBadgeColor={colors.secondary}
          />
          <View style={styles.agentInfo}>
            <Text style={styles.agentName}>{agentDisplayName}</Text>
            <Text style={styles.agentMeta}>
              {agent.agentId || agent._id}
              {agent.role ? ` • ${agent.role}` : ''}
            </Text>
            {order?.status ? (
              <View style={styles.dbStatusPill}>
                <Text style={styles.dbStatusText}>
                  DB Status: {order.status}
                </Text>
              </View>
            ) : null}
          </View>
        </View>
      </View>

      {step3Done ? (
        <View style={styles.doneActionsRow}>
          <TouchableOpacity
            testID="order-created-view-orders-btn"
            style={styles.primaryDoneBtn}
            onPress={onGoOrders}
            activeOpacity={0.9}>
            <Text style={styles.primaryDoneBtnText}>View My Orders</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.secondaryDoneBtn}
            onPress={onGoHome}
            activeOpacity={0.85}>
            <Text style={styles.secondaryDoneBtnText}>Back to Home</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      {/* Help & Society Desk Support Card */}
      <View style={styles.supportCard}>
        <View style={styles.supportLeft}>
          <View style={styles.supportIconCircle}>
            <SupportIcon color={colors.primaryDark} size={20} />
          </View>
          <View style={styles.supportTextCol}>
            <Text style={styles.supportTitle}>Need quick help?</Text>
            <Text style={styles.supportSubtitle} numberOfLines={1}>
              {shortSociety} Dedicated Society Desk
            </Text>
          </View>
        </View>
        <View style={styles.chatBadge}>
          <Text style={styles.chatBadgeText}>24/7 Desk</Text>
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
    paddingTop: 14,
    paddingBottom: 28,
    gap: 14,
  },
  card: {
    backgroundColor: colors.surfaceContainerLowest,
    borderRadius: 16,
    padding: 16,
    gap: 14,
    ...elevation.shadowSm,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(226, 231, 255, 0.7)',
    gap: 10,
  },
  cardHeaderLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minWidth: 0,
  },
  receiptIconCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.secondaryContainer,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  headerTextCol: {
    flex: 1,
    minWidth: 0,
  },
  orderIdText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 16,
    color: colors.onSurface,
  },
  etaSubtext: {
    fontFamily: typography.fontFamily,
    fontSize: 11.5,
    color: colors.onSurfaceVariant,
    marginTop: 1,
  },
  stepPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: colors.surfaceContainerHigh,
    flexShrink: 0,
  },
  stepPillText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightSemibold,
    fontSize: 11.5,
    color: colors.primaryDark,
  },
  // Timeline
  timeline: {
    position: 'relative',
    gap: 18,
    paddingTop: 4,
  },
  timelineConnector: {
    position: 'absolute',
    left: 17,
    top: 18,
    bottom: 24,
    width: 2,
    backgroundColor: colors.surfaceContainerHigh,
  },
  timelineConnectorActive: {
    backgroundColor: colors.secondaryDark,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  stepNode: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
    flexShrink: 0,
  },
  stepNodeDone: {
    backgroundColor: colors.secondaryDark,
    ...elevation.shadowSm,
  },
  stepNodeActive: {
    backgroundColor: colors.primaryContainer,
    ...elevation.shadowMd,
  },
  stepNodePrimaryActive: {
    backgroundColor: colors.primaryDark,
    ...elevation.shadowMd,
  },
  stepNodeError: {
    backgroundColor: colors.error,
  },
  stepNodePending: {
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
  },
  stepNumMuted: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 13,
    color: colors.outline,
  },
  stepContent: {
    flex: 1,
    minWidth: 0,
  },
  stepTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  stepTitle: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 14,
    color: colors.onSurface,
    flexShrink: 1,
  },
  stepTitlePrimary: {
    color: colors.primaryDark,
  },
  stepTitleMuted: {
    color: colors.outline,
  },
  stepStatusTag: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightSemibold,
    fontSize: 11.5,
  },
  stepStatusDone: {
    color: colors.secondaryDark,
  },
  stepStatusActive: {
    color: colors.primaryContainer,
  },
  stepStatusError: {
    color: colors.error,
  },
  stepStatusMuted: {
    color: colors.outline,
  },
  stepDesc: {
    fontFamily: typography.fontFamily,
    fontSize: 13,
    lineHeight: 19,
    color: colors.onSurfaceVariant,
    marginTop: 3,
  },
  autoPollHint: {
    fontFamily: typography.fontFamily,
    fontSize: 11.5,
    fontWeight: typography.weightSemibold,
    color: colors.primaryContainer,
  },
  awaitingActionsWrap: {
    marginTop: 6,
    gap: 8,
  },
  cancelErrorText: {
    fontFamily: typography.fontFamily,
    fontSize: 12,
    fontWeight: typography.weightSemibold,
    color: colors.error,
  },
  cancelRequestBtn: {
    alignSelf: 'flex-start',
    backgroundColor: colors.errorContainer,
    borderWidth: 1,
    borderColor: colors.error,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  cancelRequestBtnDisabled: {
    backgroundColor: colors.surfaceContainerLow,
    borderColor: colors.surfaceContainerHigh,
  },
  cancelRequestBtnText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 12,
    color: colors.onErrorContainer,
  },
  cancelRequestBtnTextDisabled: {
    color: colors.outline,
  },
  declinedActionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
  },
  secondaryStepBtn: {
    backgroundColor: colors.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: colors.surfaceContainerHigh,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
    marginTop: 4,
  },
  secondaryStepBtnText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 12,
    color: colors.onSurface,
  },
  payCtaWrap: {
    marginTop: 10,
  },
  payButton: {
    paddingVertical: 12,
  },
  timerBox: {
    marginTop: 10,
    backgroundColor: colors.surfaceContainerLow,
    borderRadius: 12,
    padding: 10,
    gap: 8,
  },
  timerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  timerText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 13,
    color: colors.primaryDark,
  },
  progressTrack: {
    width: '100%',
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.surfaceContainerHigh,
    overflow: 'hidden',
    marginTop: 4,
  },
  progressFill: {
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.secondary,
  },
  progressFillFull: {
    width: '100%',
    backgroundColor: colors.primaryDark,
  },
  activeBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: colors.primaryFixed,
  },
  activeBadgeText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 10,
    color: colors.colorOnPrimaryFixedVariant,
  },
  errorBox: {
    backgroundColor: colors.errorContainer,
    borderRadius: 12,
    padding: 12,
    gap: 8,
  },
  errorText: {
    fontFamily: typography.fontFamily,
    fontSize: 13,
    color: colors.onErrorContainer,
    fontWeight: typography.weightSemibold,
  },
  retryBtn: {
    alignSelf: 'flex-start',
    marginTop: 4,
    backgroundColor: gradients.buttonBackground,
    backgroundImage: gradients.primaryCss,
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  retryBtnText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 12,
    color: colors.white,
  },
  // Agent Summary
  sectionLabel: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 11,
    color: colors.outline,
    letterSpacing: 0.6,
  },
  agentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  agentInfo: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  agentName: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 16,
    color: colors.onSurface,
  },
  agentMeta: {
    fontFamily: typography.fontFamily,
    fontSize: 12.5,
    color: colors.onSurfaceVariant,
  },
  dbStatusPill: {
    alignSelf: 'flex-start',
    marginTop: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: colors.surfaceContainer,
  },
  dbStatusText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 10.5,
    color: colors.primaryDark,
  },
  doneActionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  primaryDoneBtn: {
    flex: 1,
    backgroundColor: gradients.buttonBackground,
    backgroundImage: gradients.primaryCss,
    borderRadius: 999,
    paddingVertical: 13,
    alignItems: 'center',
  },
  primaryDoneBtnText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 13.5,
    color: colors.white,
  },
  secondaryDoneBtn: {
    flex: 1,
    backgroundColor: colors.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: colors.surfaceContainerHigh,
    borderRadius: 999,
    paddingVertical: 13,
    alignItems: 'center',
  },
  secondaryDoneBtnText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 13.5,
    color: colors.onSurface,
  },
  // Support Card
  supportCard: {
    backgroundColor: colors.surfaceContainerLowest,
    borderRadius: 16,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    ...elevation.shadowSm,
  },
  supportLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minWidth: 0,
  },
  supportIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.surfaceContainerHigh,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  supportTextCol: {
    flex: 1,
    minWidth: 0,
  },
  supportTitle: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightSemibold,
    fontSize: 14,
    color: colors.onSurface,
  },
  supportSubtitle: {
    fontFamily: typography.fontFamily,
    fontSize: 12,
    color: colors.onSurfaceVariant,
  },
  chatBadge: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: colors.secondaryContainer,
    flexShrink: 0,
  },
  chatBadgeText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 11.5,
    color: colors.onSecondaryContainer,
  },
});
