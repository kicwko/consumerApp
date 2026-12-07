import React, { useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { colors, elevation, gradients } from '../theme/colors';
import { typography } from '../theme/typography';

type Props = {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  rightSymbol?: string;
  style?: StyleProp<ViewStyle>;
  borderRadius?: number;
};

/**
 * Primary CTA button using the Kweecko 316deg indigo-to-teal gradient
 * ($grediant-primary) and active/pressed hover gradient ($grediant-primary-hover).
 */
export function GradientButton({
  label,
  onPress,
  loading = false,
  disabled = false,
  rightSymbol,
  style,
  borderRadius = 999,
}: Props) {
  const [pressed, setPressed] = useState(false);

  return (
    <TouchableOpacity
      style={[
        styles.button,
        {
          borderRadius,
          backgroundColor: pressed
            ? gradients.buttonBackgroundHover
            : gradients.buttonBackground,
          backgroundImage: pressed
            ? gradients.primaryHoverCss
            : gradients.primaryCss,
        },
        (disabled || loading) && styles.disabled,
        style,
      ]}
      onPress={onPress}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      disabled={disabled || loading}
      activeOpacity={0.92}>
      {loading ? (
        <ActivityIndicator color={colors.white} />
      ) : (
        <View style={styles.content}>
          <Text style={styles.label}>{label}</Text>
          {rightSymbol ? <Text style={styles.arrow}>{rightSymbol}</Text> : null}
        </View>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: {
    paddingVertical: 16,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
    ...elevation.shadowMd,
  },
  disabled: {
    opacity: 0.72,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  label: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightSemibold,
    fontSize: 16,
    color: colors.white,
  },
  arrow: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 18,
    color: colors.white,
  },
});
