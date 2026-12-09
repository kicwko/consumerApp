import React, { useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { GradientButton } from '../components/GradientButton';
import { KweeckoLogo } from '../components/KweeckoLogo';
import { signOutUser } from '../services/firebaseAuth';
import { colors, elevation } from '../theme/colors';
import { typography } from '../theme/typography';

type Props = {
  status: string;
  comment: string;
  consumerID?: string;
  identifier?: string;
  onRetry?: () => void;
};

/**
 * Displayed right after login when getCustomerData returns a Blocked status,
 * showing the user's status along with the administration comment.
 */
export function BlockedStatusScreen({
  status,
  comment,
  consumerID,
  identifier,
  onRetry,
}: Props) {
  const [signingOut, setSigningOut] = useState(false);

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await signOutUser();
    } finally {
      setSigningOut(false);
    }
  };

  const displayStatus = status.trim() || 'Blocked';
  const displayComment =
    comment.trim() ||
    'Your account has been blocked by administration. Please contact support for assistance.';

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}>
      <KweeckoLogo compact />

      <View style={styles.card}>
        <View style={styles.statusBadge}>
          <View style={styles.statusDot} />
          <Text style={styles.statusBadgeText}>
            STATUS: {displayStatus.toUpperCase()}
          </Text>
        </View>

        <Text style={styles.heading}>Account Access Restricted</Text>
        <Text style={styles.subtext}>
          We found an issue with your Kweecko resident account status. Please
          review the details below.
        </Text>

        <View style={styles.commentBox}>
          <Text style={styles.commentLabel}>Admin Comment</Text>
          <Text style={styles.commentText}>{displayComment}</Text>
        </View>

        {(consumerID || identifier) && (
          <View style={styles.metaBox}>
            {consumerID ? (
              <View style={styles.metaRow}>
                <Text style={styles.metaLabel}>Consumer ID</Text>
                <Text style={styles.metaValue}>{consumerID}</Text>
              </View>
            ) : null}
            {identifier ? (
              <View style={styles.metaRow}>
                <Text style={styles.metaLabel}>Account</Text>
                <Text style={styles.metaValue}>{identifier}</Text>
              </View>
            ) : null}
          </View>
        )}
      </View>

      {onRetry && (
        <GradientButton
          label="Refresh Status"
          borderRadius={12}
          onPress={onRetry}
          style={styles.primaryCta}
        />
      )}

      <TouchableOpacity
        style={styles.signOutButton}
        onPress={handleSignOut}
        disabled={signingOut}
        activeOpacity={0.85}>
        {signingOut ? (
          <ActivityIndicator color={colors.error} />
        ) : (
          <Text style={styles.signOutButtonText}>Sign Out</Text>
        )}
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  content: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingTop: 32,
    paddingBottom: 48,
    justifyContent: 'center',
  },
  card: {
    backgroundColor: colors.surfaceContainerLowest,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.surfaceContainerHigh,
    padding: 20,
    marginTop: 28,
    ...elevation.shadowMd,
  },
  statusBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.errorContainer,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    gap: 8,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.error,
  },
  statusBadgeText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 12,
    letterSpacing: 0.6,
    color: colors.onErrorContainer,
  },
  heading: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 24,
    color: colors.onSurface,
    marginTop: 16,
  },
  subtext: {
    fontFamily: typography.fontFamily,
    fontSize: 14,
    lineHeight: 20,
    color: colors.onSurfaceVariant,
    marginTop: 8,
  },
  commentBox: {
    backgroundColor: colors.errorContainer,
    borderRadius: 12,
    padding: 14,
    marginTop: 18,
  },
  commentLabel: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightSemibold,
    fontSize: 12,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    color: colors.onErrorContainer,
    marginBottom: 4,
  },
  commentText: {
    fontFamily: typography.fontFamily,
    fontSize: 15,
    lineHeight: 22,
    color: colors.onErrorContainer,
    fontWeight: typography.weightSemibold,
  },
  metaBox: {
    marginTop: 16,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: colors.surfaceContainer,
    gap: 8,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  metaLabel: {
    fontFamily: typography.fontFamily,
    fontSize: 13,
    color: colors.outline,
  },
  metaValue: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightSemibold,
    fontSize: 13,
    color: colors.onSurface,
  },
  primaryCta: {
    marginTop: 24,
  },
  signOutButton: {
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.error,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: 12,
  },
  signOutButtonText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightSemibold,
    fontSize: 16,
    color: colors.error,
  },
});
