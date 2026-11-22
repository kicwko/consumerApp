import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { KweeckoLogo } from '../components/KweeckoLogo';
import { updateUserDisplayName } from '../services/firebaseAuth';
import {
  formatCoordinates,
  getCurrentLocation,
} from '../services/locationService';
import { saveProfile, type Gender } from '../services/profileService';
import { colors } from '../theme/colors';
import { typography } from '../theme/typography';

type Props = {
  uid: string;
  onComplete: (name: string) => void;
};

const GENDER_OPTIONS: { label: string; value: Gender }[] = [
  { label: 'Male', value: 'male' },
  { label: 'Female', value: 'female' },
  { label: 'Other', value: 'other' },
];

/**
 * One-time profile completion form shown right after login, before the
 * user reaches the home screen. Styled to match the Sign In / Welcome
 * screens (same logo, colors, input/button styles).
 */
export function ProfileFormScreen({ uid, onComplete }: Props) {
  const [name, setName] = useState('');
  const [dob, setDob] = useState('');
  const [gender, setGender] = useState<Gender | null>(null);
  const [address, setAddress] = useState('');
  const [detectingLocation, setDetectingLocation] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleDetectLocation = async () => {
    setError(null);
    setDetectingLocation(true);
    try {
      const coords = await getCurrentLocation();
      const placeholder = formatCoordinates(coords);
      setAddress(prev => (prev.trim() ? `${prev.trim()}\n${placeholder}` : placeholder));
    } catch (err) {
      setError(
        (err as { message?: string } | null)?.message ??
          'Could not detect your location. Please enter your address manually.',
      );
    } finally {
      setDetectingLocation(false);
    }
  };

  const validate = (): string | null => {
    if (!name.trim()) {
      return 'Please enter your name.';
    }
    if (!/^\d{2}\/\d{2}\/\d{4}$/.test(dob.trim())) {
      return 'Enter your date of birth as DD/MM/YYYY.';
    }
    const [day, month, year] = dob.trim().split('/').map(Number);
    const isValidDate =
      month >= 1 &&
      month <= 12 &&
      day >= 1 &&
      day <= 31 &&
      year >= 1900 &&
      year <= new Date().getFullYear();
    if (!isValidDate) {
      return 'That date of birth looks invalid.';
    }
    if (!gender) {
      return 'Please select your gender.';
    }
    if (!address.trim()) {
      return 'Please enter your complete address.';
    }
    return null;
  };

  const handleSubmit = async () => {
    const validationError = validate();
    if (validationError) {
      setError(validationError);
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await saveProfile(uid, {
        name: name.trim(),
        dob: dob.trim(),
        gender: gender as Gender,
        address: address.trim(),
      });
      try {
        await updateUserDisplayName(name);
      } catch {
        // Non-fatal: the local profile save above is what unblocks the app.
      }
      onComplete(name.trim());
    } catch (err) {
      setError(
        (err as { message?: string } | null)?.message ??
          'Could not save your profile. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled">
        <KweeckoLogo compact />

        <Text style={styles.heading}>Complete Your Profile</Text>
        <Text style={styles.subtext}>
          Tell us a bit about yourself to personalize your experience.
        </Text>

        {error && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}

        <Text style={styles.label}>Name</Text>
        <TextInput
          style={styles.input}
          placeholder="Your full name"
          placeholderTextColor={colors.textMuted}
          value={name}
          onChangeText={setName}
        />

        <Text style={styles.label}>Date of Birth</Text>
        <TextInput
          style={styles.input}
          placeholder="DD/MM/YYYY"
          placeholderTextColor={colors.textMuted}
          keyboardType="number-pad"
          maxLength={10}
          value={dob}
          onChangeText={setDob}
        />

        <Text style={styles.label}>Gender</Text>
        <View style={styles.genderRow}>
          {GENDER_OPTIONS.map(option => {
            const selected = gender === option.value;
            return (
              <TouchableOpacity
                key={option.value}
                style={[styles.genderPill, selected && styles.genderPillSelected]}
                onPress={() => setGender(option.value)}
                activeOpacity={0.85}>
                <Text
                  style={[
                    styles.genderPillText,
                    selected && styles.genderPillTextSelected,
                  ]}>
                  {option.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={styles.label}>Complete Address</Text>
        <TextInput
          style={[styles.input, styles.addressInput]}
          placeholder="House/Flat No., Street, Area, City, Pincode"
          placeholderTextColor={colors.textMuted}
          multiline
          numberOfLines={4}
          value={address}
          onChangeText={setAddress}
        />

        <TouchableOpacity
          style={styles.detectButton}
          onPress={handleDetectLocation}
          disabled={detectingLocation}
          activeOpacity={0.85}>
          {detectingLocation ? (
            <ActivityIndicator color={colors.coral} />
          ) : (
            <Text style={styles.detectButtonText}>📍 Detect My Location</Text>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.primaryButton}
          onPress={handleSubmit}
          disabled={submitting}
          activeOpacity={0.85}>
          {submitting ? (
            <ActivityIndicator color={colors.white} />
          ) : (
            <Text style={styles.primaryButtonText}>Save & Continue</Text>
          )}
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.backgroundPeach,
  },
  content: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingTop: 24,
    paddingBottom: 48,
  },
  heading: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 28,
    color: colors.textDark,
    marginTop: 24,
  },
  subtext: {
    fontFamily: typography.fontFamily,
    fontSize: 15,
    lineHeight: 22,
    color: colors.textMuted,
    marginTop: 8,
    marginBottom: 20,
  },
  errorBox: {
    backgroundColor: '#FFEAEA',
    borderColor: colors.coral,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    marginBottom: 16,
  },
  errorText: {
    fontFamily: typography.fontFamily,
    fontSize: 14,
    color: colors.coral,
    lineHeight: 20,
  },
  label: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightSemibold,
    fontSize: 14,
    color: colors.textDark,
    marginBottom: 8,
    marginTop: 12,
  },
  input: {
    backgroundColor: colors.white,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 15,
    color: colors.textDark,
  },
  addressInput: {
    minHeight: 90,
    textAlignVertical: 'top',
  },
  genderRow: {
    flexDirection: 'row',
    gap: 10,
  },
  genderPill: {
    flex: 1,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.white,
    paddingVertical: 12,
    alignItems: 'center',
  },
  genderPillSelected: {
    borderColor: colors.coral,
    backgroundColor: colors.badgeBackground,
  },
  genderPillText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightSemibold,
    fontSize: 14,
    color: colors.textMuted,
  },
  genderPillTextSelected: {
    color: colors.coral,
  },
  detectButton: {
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: colors.coral,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 20,
  },
  detectButtonText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightSemibold,
    fontSize: 15,
    color: colors.coral,
  },
  primaryButton: {
    backgroundColor: colors.coral,
    borderRadius: 999,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 16,
  },
  primaryButtonText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightSemibold,
    fontSize: 16,
    color: colors.white,
  },
});
