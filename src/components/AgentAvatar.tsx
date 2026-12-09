import React, { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { colors } from '../theme/colors';
import { typography } from '../theme/typography';
import { CheckIcon } from './Icons';

type Props = {
  photoUrl: string | null;
  displayName: string;
  isVerified: boolean;
  size?: number;
  verifiedBadgeColor?: string;
};

export function toTitleCase(value: string): string {
  return value
    .trim()
    .split(/\s+/)
    .map(word =>
      word.length > 0
        ? word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
        : '',
    )
    .join(' ');
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return 'KP';
  }
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0].charAt(0)}${parts[parts.length - 1].charAt(0)}`.toUpperCase();
}

/**
 * Shared agent avatar component with initials fallback and verified badge.
 */
export function AgentAvatar({
  photoUrl,
  displayName,
  isVerified,
  size = 56,
  verifiedBadgeColor = colors.primary,
}: Props) {
  const [imgFailed, setImgFailed] = useState(false);
  const radius = size / 2;

  return (
    <View style={styles.avatarWrap}>
      <View
        style={[
          styles.avatarCircle,
          { width: size, height: size, borderRadius: radius },
        ]}>
        {photoUrl && !imgFailed ? (
          <Image
            source={{ uri: photoUrl }}
            style={{ width: size, height: size }}
            onError={() => setImgFailed(true)}
          />
        ) : (
          <Text style={styles.avatarInitials}>{getInitials(displayName)}</Text>
        )}
      </View>
      {isVerified ? (
        <View
          style={[
            styles.verifiedBadge,
            { backgroundColor: verifiedBadgeColor },
          ]}>
          <CheckIcon color={colors.white} size={9} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  avatarWrap: {
    position: 'relative',
    flexShrink: 0,
  },
  avatarCircle: {
    backgroundColor: colors.surfaceContainer,
    borderWidth: 2,
    borderColor: colors.surfaceContainer,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarInitials: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 18,
    color: colors.primary,
  },
  verifiedBadge: {
    position: 'absolute',
    bottom: -1,
    right: -1,
    width: 19,
    height: 19,
    borderRadius: 9.5,
    borderWidth: 1.5,
    borderColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
