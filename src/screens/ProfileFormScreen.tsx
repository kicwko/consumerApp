import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GradientButton } from '../components/GradientButton';
import { KweeckoLogo } from '../components/KweeckoLogo';
import {
  MapPinPickerModal,
  type PinnedLocationResult,
} from '../components/MapPinPickerModal';
import { captureSelfie } from '../services/cameraService';
import {
  formatDobToIso,
  formatGeocodeAddress,
  formatIsoToDob,
  getLoginMethod,
  normalizeMobileNumber,
  reverseGeocode,
  updateCustomerData,
  type CustomerRecord,
} from '../services/consumerApi';
import {
  signOutUser,
  updateUserDisplayName,
  type User,
} from '../services/firebaseAuth';
import {
  formatCoordinates,
  getCurrentLocation,
  type Coordinates,
} from '../services/locationService';
import { saveProfile, type Gender } from '../services/profileService';
import { colors, elevation } from '../theme/colors';
import { typography } from '../theme/typography';

type Props = {
  user: User;
  existingCustomer?: CustomerRecord | null;
  onComplete: (name: string) => void;
};

const GENDER_OPTIONS: { label: string; apiValue: 'Male' | 'Female' | 'Other'; value: Gender }[] = [
  { label: 'Male', apiValue: 'Male', value: 'male' },
  { label: 'Female', apiValue: 'Female', value: 'female' },
  { label: 'Other', apiValue: 'Other', value: 'other' },
];

function parseInitialGender(raw?: string): Gender {
  const normalized = raw?.trim().toLowerCase();
  if (normalized === 'male' || normalized === 'female' || normalized === 'other') {
    return normalized;
  }
  return 'male';
}

function formatDobInput(text: string): string {
  const digits = text.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 2) {
    return digits;
  }
  if (digits.length <= 4) {
    return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  }
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

/**
 * Resident onboarding form shown after login when getCustomerData reports a
 * new customer. Prefills and locks the login identifier (mobile number for
 * phone auth, email address for Google/email auth) and submits to
 * PUT /api/consumers/updateCustomerData.
 */
export function ProfileFormScreen({ user, existingCustomer, onComplete }: Props) {
  const insets = useSafeAreaInsets();
  const loginMethod = useMemo(() => getLoginMethod(user), [user]);

  const authPhone = user.phoneNumber?.trim() || '';
  const authEmail = user.email?.trim() || '';

  const isMobileLocked = loginMethod === 'mobile' && Boolean(authPhone);
  const isEmailLocked =
    (loginMethod === 'google' || loginMethod === 'email') && Boolean(authEmail);

  const [fullName, setFullName] = useState(
    existingCustomer?.name?.trim() || user.displayName?.trim() || '',
  );
  const [emailAddress, setEmailAddress] = useState(
    isEmailLocked ? authEmail : existingCustomer?.email?.trim() || authEmail,
  );
  const [mobileNumber, setMobileNumber] = useState(
    isMobileLocked
      ? authPhone
      : normalizeMobileNumber(existingCustomer?.mobileNumber || authPhone)
          .replace(/\D/g, '')
          .slice(0, 10),
  );
  const [dob, setDob] = useState(
    existingCustomer?.dateOfBirth
      ? formatIsoToDob(existingCustomer.dateOfBirth)
      : '',
  );
  const [gender, setGender] = useState<Gender>(
    parseInitialGender(existingCustomer?.gender),
  );
  const [societyName, setSocietyName] = useState('');
  const [streetAddress, setStreetAddress] = useState(
    existingCustomer?.location?.address?.trim() || '',
  );
  const [coords, setCoords] = useState<Coordinates | null>(() => {
    const lat =
      existingCustomer?.location?.lat ?? existingCustomer?.location?.latitude;
    const lng =
      existingCustomer?.location?.long ?? existingCustomer?.location?.longitude;
    if (typeof lat === 'number' && typeof lng === 'number') {
      return { latitude: lat, longitude: lng };
    }
    return null;
  });

  const [photoUri, setPhotoUri] = useState<string | null>(
    existingCustomer?.photo || user.photoURL || null,
  );
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);
  const [capturingSelfie, setCapturingSelfie] = useState(false);
  const [photoFeedback, setPhotoFeedback] = useState<string | null>(null);
  const [detectingLocation, setDetectingLocation] = useState(false);
  const [mapPickerVisible, setMapPickerVisible] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleCaptureSelfie = async () => {
    if (capturingSelfie) {
      return;
    }
    setPhotoFeedback(null);
    setError(null);
    setCapturingSelfie(true);
    try {
      const selfie = await captureSelfie();
      if (selfie) {
        setPhotoUri(selfie.uri);
        setPhotoDataUrl(selfie.dataUrl);
        setPhotoFeedback('Selfie captured');
      }
    } catch (err) {
      setPhotoFeedback(
        (err as { message?: string } | null)?.message ??
        'Could not open camera. Please try again.',
      );
    } finally {
      setCapturingSelfie(false);
    }
  };

  const handleDetectLocation = async () => {
    setError(null);
    setDetectingLocation(true);
    try {
      const detected = await getCurrentLocation();
      const nextCoords: Coordinates = {
        latitude: Number(detected.latitude.toFixed(6)),
        longitude: Number(detected.longitude.toFixed(6)),
      };
      setCoords(nextCoords);

      const geocoded = await reverseGeocode(
        nextCoords.latitude,
        nextCoords.longitude,
      );
      const resolvedAddress = formatGeocodeAddress(geocoded);

      if (resolvedAddress) {
        setStreetAddress(resolvedAddress);
      } else {
        setError(
          'GPS coordinates captured, but address lookup was unavailable. Please enter your locality or use Pin on Map.',
        );
      }
    } catch (err) {
      setError(
        (err as { message?: string } | null)?.message ??
          'Could not detect your location. Please try Pin on Map or enter your locality manually.',
      );
    } finally {
      setDetectingLocation(false);
    }
  };

  const handleConfirmMapPin = (pinned: PinnedLocationResult) => {
    setCoords({
      latitude: Number(pinned.lat.toFixed(6)),
      longitude: Number(pinned.long.toFixed(6)),
    });
    if (pinned.address.trim()) {
      setStreetAddress(pinned.address.trim());
    }
    setError(null);
    setMapPickerVisible(false);
  };

  const handleMobileChange = (text: string) => {
    if (isMobileLocked) {
      return;
    }
    setMobileNumber(text.replace(/\D/g, '').slice(0, 10));
  };

  const validate = (): string | null => {
    if (!fullName.trim()) {
      return 'Please enter your full name.';
    }
    const trimmedEmail = emailAddress.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      return 'Please enter a valid email address.';
    }
    const phoneDigits = normalizeMobileNumber(mobileNumber).replace(/\D/g, '');
    if (phoneDigits.length !== 10) {
      return 'Please enter a valid 10-digit mobile number.';
    }
    const cleanDob = dob.trim();
    if (!/^\d{2}\/\d{2}\/\d{4}$/.test(cleanDob)) {
      return 'Enter your date of birth as DD/MM/YYYY.';
    }
    const [day, month, year] = cleanDob.split('/').map(Number);
    const parsedDate = new Date(year, month - 1, day);
    const isValidDate =
      month >= 1 &&
      month <= 12 &&
      day >= 1 &&
      day <= 31 &&
      year >= 1900 &&
      year <= new Date().getFullYear() &&
      parsedDate.getFullYear() === year &&
      parsedDate.getMonth() === month - 1 &&
      parsedDate.getDate() === day;
    if (!isValidDate) {
      return 'That date of birth looks invalid.';
    }
    if (!gender) {
      return 'Please select your gender.';
    }
    if (!societyName.trim()) {
      return 'Please enter your gated society or apartment name.';
    }
    if (!streetAddress.trim()) {
      return 'Please enter your street or locality.';
    }
    if (
      !coords ||
      !Number.isFinite(coords.latitude) ||
      !Number.isFinite(coords.longitude)
    ) {
      return 'Please detect GPS or pin your location to capture Lat/Long.';
    }
    return null;
  };

  const isFormComplete = validate() === null;

  const handleSubmit = async () => {
    const validationError = validate();
    if (validationError) {
      setError(validationError);
      return;
    }

    setError(null);
    setSubmitting(true);
    const trimmedName = fullName.trim();
    const trimmedEmail = emailAddress.trim().toLowerCase();
    const normalizedPhone = normalizeMobileNumber(mobileNumber);
    const selectedGender =
      GENDER_OPTIONS.find(opt => opt.value === gender)?.apiValue ?? 'Other';
    const combinedAddress = [societyName.trim(), streetAddress.trim()]
      .filter(Boolean)
      .join(', ');

    try {
      await updateCustomerData(
        user,
        {
          name: trimmedName,
          email: trimmedEmail,
          mobileNumber: normalizedPhone,
          gender: selectedGender,
          dateOfBirth: formatDobToIso(dob.trim()),
          location: {
            address: combinedAddress,
            ...(coords ? { lat: coords.latitude, long: coords.longitude } : {}),
          },
          ...(photoDataUrl ? { photo: photoDataUrl } : {}),
        },
        existingCustomer,
      );

      try {
        await saveProfile(user.uid, {
          name: trimmedName,
          email: trimmedEmail,
          mobileNumber: normalizedPhone,
          dob: dob.trim(),
          gender: gender as Gender,
          societyName: societyName.trim(),
          streetAddress: streetAddress.trim(),
          address: combinedAddress,
        });
      } catch {
        // Non-fatal: remote update succeeded.
      }

      try {
        await updateUserDisplayName(trimmedName);
      } catch {
        // Non-fatal: remote update succeeded.
      }

      onComplete(trimmedName);
    } catch (err) {
      setError(
        (err as { message?: string } | null)?.message ??
        'Could not update your profile. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await signOutUser();
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {/* Top Bar */}
      <View style={[styles.topBar, { paddingTop: Math.max(insets.top, 12) }]}>
        <View style={styles.topBarSide} />
        <KweeckoLogo compact />
        <TouchableOpacity
          style={styles.topBarAction}
          onPress={handleSignOut}
          disabled={signingOut || submitting}>
          <Text style={styles.signOutLink}>
            {signingOut ? '...' : 'Sign Out'}
          </Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        {/* Header Greeting */}
        <View style={styles.greetingBlock}>
          <Text style={styles.heading}>Welcome to Kweecko! {'\uD83D\uDC4B'}</Text>
          <Text style={styles.subtext}>
            Set up your resident profile to unlock instant verified society
            services and seamless gate approvals.
          </Text>
        </View>

        {/* Resident Photo Card */}
        <View style={styles.photoCard}>
          <View style={styles.avatarWrapper}>
            <View style={styles.avatarCircle}>
              {photoUri ? (
                <Image
                  source={{ uri: photoUri }}
                  style={styles.avatarImage}
                />
              ) : (
                <Text style={styles.avatarPlaceholderIcon}>{'\uD83D\uDC64'}</Text>
              )}
            </View>
            <TouchableOpacity
              accessibilityLabel="Change photo"
              testID="change-pic-camera-btn"
              style={styles.cameraButton}
              onPress={handleCaptureSelfie}
              disabled={capturingSelfie}
              activeOpacity={0.85}>
              <Text style={styles.cameraButtonIcon}>{'\uD83D\uDCF7'}</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.photoTextCol}>
            <View style={styles.photoHeaderRow}>
              <Text style={styles.photoTitle}>Resident Photo</Text>
              <View style={styles.recommendedPill}>
                <Text style={styles.recommendedText}>Recommended</Text>
              </View>
            </View>
            <Text style={styles.photoDesc}>
              Helps verified service technicians identify you safely at the gate.
            </Text>
            <TouchableOpacity
              style={styles.captureSelfieButton}
              onPress={handleCaptureSelfie}
              disabled={capturingSelfie}
              activeOpacity={0.85}>
              {capturingSelfie ? (
                <ActivityIndicator color={colors.primaryContainer} size="small" />
              ) : (
                <Text style={styles.captureSelfieText}>
                  {photoDataUrl ? 'Retake Selfie' : 'Capture Selfie'}
                </Text>
              )}
            </TouchableOpacity>
            {photoFeedback && (
              <Text style={styles.photoHint}>{photoFeedback}</Text>
            )}
          </View>
        </View>

        {error && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}

        {/* Form Fields */}
        <View style={styles.formStack}>
          {/* Full Name */}
          <FieldGroup label="Full Name">
            <View style={styles.inputShell}>
              <Text style={styles.inputIcon}>{'\uD83E\uDEAA'}</Text>
              <TextInput
                style={styles.inputText}
                placeholder="Enter your official name"
                placeholderTextColor={colors.outline}
                value={fullName}
                onChangeText={setFullName}
                autoCapitalize="words"
              />
            </View>
          </FieldGroup>

          {/* Email Address */}
          <FieldGroup
            label="Email Address"
            badge={isEmailLocked ? 'Verified' : undefined}>
            <View
              style={[
                styles.inputShell,
                isEmailLocked && styles.inputShellDisabled,
              ]}>
              <Text style={styles.inputIcon}>{'\u2709\uFE0F'}</Text>
              <TextInput
                style={[
                  styles.inputText,
                  isEmailLocked && styles.inputTextDisabled,
                ]}
                placeholder="e.g. rohit.sharma@example.com"
                placeholderTextColor={colors.outline}
                keyboardType="email-address"
                autoCapitalize="none"
                value={emailAddress}
                onChangeText={setEmailAddress}
                editable={!isEmailLocked}
                selectTextOnFocus={!isEmailLocked}
              />
              {isEmailLocked && (
                <Text style={styles.lockGlyph}>{'\uD83D\uDD12'}</Text>
              )}
            </View>
          </FieldGroup>

          {/* Mobile Number */}
          <FieldGroup
            label="Mobile Number"
            badge={isMobileLocked ? 'Verified' : undefined}>
            <View
              style={[
                styles.inputShell,
                isMobileLocked && styles.inputShellDisabled,
              ]}>
              <Text style={styles.inputIcon}>{'\uD83D\uDCDE'}</Text>
              <TextInput
                style={[
                  styles.inputText,
                  isMobileLocked && styles.inputTextDisabled,
                ]}
                placeholder={isMobileLocked ? '+91 98765 43210' : '10-digit mobile number'}
                placeholderTextColor={colors.outline}
                keyboardType="phone-pad"
                maxLength={isMobileLocked ? undefined : 10}
                value={mobileNumber}
                onChangeText={handleMobileChange}
                editable={!isMobileLocked}
                selectTextOnFocus={!isMobileLocked}
              />
              {isMobileLocked && (
                <Text style={styles.lockGlyph}>{'\uD83D\uDD12'}</Text>
              )}
            </View>
          </FieldGroup>

          {/* Date of Birth */}
          <FieldGroup label="Date of Birth">
            <View style={styles.inputShell}>
              <Text style={styles.inputIcon}>{'\uD83D\uDCC5'}</Text>
              <TextInput
                style={styles.inputText}
                placeholder="DD/MM/YYYY"
                placeholderTextColor={colors.outline}
                keyboardType="number-pad"
                maxLength={10}
                value={dob}
                onChangeText={text => setDob(formatDobInput(text))}
              />
            </View>
          </FieldGroup>

          {/* Gender Segmented Control */}
          <FieldGroup label="Gender">
            <View style={styles.genderTrack}>
              {GENDER_OPTIONS.map(option => {
                const selected = gender === option.value;
                return (
                  <TouchableOpacity
                    key={option.value}
                    style={[
                      styles.genderPill,
                      selected && styles.genderPillSelected,
                    ]}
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
          </FieldGroup>

          {/* Gated Society / Apartment Name */}
          <FieldGroup label="Gated Society / Apartment Name">
            <View style={styles.inputShell}>
              <Text style={styles.inputIcon}>{'\uD83C\uDFE2'}</Text>
              <TextInput
                style={styles.inputText}
                placeholder="e.g. Prestige Lakeview, Flat 402"
                placeholderTextColor={colors.outline}
                value={societyName}
                onChangeText={setSocietyName}
              />
            </View>
          </FieldGroup>

          {/* Street / Locality */}
          <FieldGroup label="Street / Locality">
            <View style={styles.inputShell}>
              <Text style={styles.inputIcon}>{'\uD83D\uDCCD'}</Text>
              <TextInput
                style={styles.inputText}
                placeholder="Locality, Landmark"
                placeholderTextColor={colors.outline}
                value={streetAddress}
                onChangeText={setStreetAddress}
              />
            </View>
          </FieldGroup>

          {/* GPS Location Card */}
          <View style={styles.gpsCard}>
            <View style={styles.gpsInfo}>
              <Text style={styles.gpsTitle}>GPS Location (Required)</Text>
              <Text style={styles.gpsSubtitle} testID="profile-gps-coords-text">
                {coords
                  ? formatCoordinates(coords)
                  : 'Detect GPS or Pin on Map to capture exact Lat/Long'}
              </Text>
            </View>
            <View style={styles.gpsActionsCol}>
              <TouchableOpacity
                testID="profile-detect-gps-btn"
                style={styles.gpsButton}
                onPress={handleDetectLocation}
                disabled={detectingLocation}
                activeOpacity={0.85}>
                {detectingLocation ? (
                  <ActivityIndicator color={colors.primaryContainer} size="small" />
                ) : (
                  <Text style={styles.gpsButtonText}>
                    {coords ? 'Recalibrate' : 'Detect GPS'}
                  </Text>
                )}
              </TouchableOpacity>
              <TouchableOpacity
                testID="profile-pin-map-btn"
                style={styles.gpsSecondaryButton}
                onPress={() => setMapPickerVisible(true)}
                activeOpacity={0.85}>
                <Text style={styles.gpsButtonText}>Pin on Map</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </ScrollView>

      {/* Sticky Bottom Action Area: only show CTA once all required details + Lat/Long are entered */}
      {isFormComplete ? (
        <View
          style={[
            styles.stickyFooter,
            { paddingBottom: Math.max(insets.bottom, 16) },
          ]}>
          <GradientButton
            label="Complete Profile"
            rightSymbol={'\u2192'}
            borderRadius={14}
            loading={submitting}
            onPress={handleSubmit}
          />
        </View>
      ) : (
        <View
          testID="profile-incomplete-hint"
          style={[
            styles.stickyFooterHintBar,
            { paddingBottom: Math.max(insets.bottom, 16) },
          ]}>
          <Text style={styles.incompleteHintText}>
            Fill all required details (Name, Email, 10-digit Mobile, DOB,
            Society, Address &amp; GPS Lat/Long) to unlock Complete Profile.
          </Text>
        </View>
      )}

      <MapPinPickerModal
        visible={mapPickerVisible}
        initialLat={coords?.latitude}
        initialLong={coords?.longitude}
        onClose={() => setMapPickerVisible(false)}
        onConfirmPin={handleConfirmMapPin}
      />
    </KeyboardAvoidingView>
  );
}

function FieldGroup({
  label,
  badge,
  children,
}: {
  label: string;
  badge?: string;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.fieldGroup}>
      <View style={styles.labelRow}>
        <Text style={styles.label}>{label}</Text>
        {badge ? (
          <View style={styles.verifiedBadge}>
            <Text style={styles.verifiedBadgeText}>{badge}</Text>
          </View>
        ) : null}
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 12,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.surfaceContainerHigh,
  },
  topBarSide: {
    width: 64,
  },
  topBarAction: {
    width: 64,
    alignItems: 'flex-end',
  },
  signOutLink: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightSemibold,
    fontSize: 13,
    color: colors.outline,
  },
  scroll: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 32,
  },
  greetingBlock: {
    gap: 6,
    marginBottom: 20,
  },
  heading: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 28,
    lineHeight: 34,
    letterSpacing: -0.4,
    color: colors.onSurface,
  },
  subtext: {
    fontFamily: typography.fontFamily,
    fontSize: 14,
    lineHeight: 20,
    color: colors.onSurfaceVariant,
  },
  photoCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    padding: 16,
    borderRadius: 16,
    backgroundColor: colors.surfaceContainerLowest,
    marginBottom: 22,
    ...elevation.shadowSm,
  },
  avatarWrapper: {
    position: 'relative',
  },
  avatarCircle: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: colors.surfaceContainer,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImage: {
    width: 76,
    height: 76,
  },
  avatarPlaceholderIcon: {
    fontSize: 32,
  },
  cameraButton: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.primaryContainer,
    alignItems: 'center',
    justifyContent: 'center',
    ...elevation.shadowMd,
  },
  cameraButtonIcon: {
    fontSize: 13,
  },
  photoTextCol: {
    flex: 1,
  },
  photoHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  photoTitle: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightSemibold,
    fontSize: 14,
    color: colors.onSurface,
  },
  recommendedPill: {
    backgroundColor: 'rgba(99, 251, 211, 0.35)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  recommendedText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 11,
    color: colors.colorSecondary,
  },
  photoDesc: {
    fontFamily: typography.fontFamily,
    fontSize: 13,
    lineHeight: 18,
    color: colors.onSurfaceVariant,
    marginTop: 4,
  },
  photoHint: {
    fontFamily: typography.fontFamily,
    fontSize: 12,
    color: colors.primaryContainer,
    marginTop: 6,
  },
  captureSelfieButton: {
    alignSelf: 'flex-start',
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: colors.surfaceContainerLow,
    borderWidth: 1,
    borderColor: colors.primaryFixedDim,
  },
  captureSelfieText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightSemibold,
    fontSize: 12,
    color: colors.primaryContainer,
  },
  errorBox: {
    backgroundColor: colors.errorContainer,
    borderRadius: 12,
    padding: 12,
    marginBottom: 18,
  },
  errorText: {
    fontFamily: typography.fontFamily,
    fontSize: 13,
    lineHeight: 19,
    color: colors.onErrorContainer,
    fontWeight: typography.weightSemibold,
  },
  formStack: {
    gap: 16,
  },
  fieldGroup: {
    gap: 6,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  label: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightSemibold,
    fontSize: 12,
    letterSpacing: 0.2,
    color: colors.onSurface,
  },
  verifiedBadge: {
    backgroundColor: colors.badgeActiveBg,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  verifiedBadgeText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightSemibold,
    fontSize: 11,
    color: colors.badgeActiveText,
  },
  inputShell: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 48,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: colors.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: colors.surfaceContainerHigh,
  },
  inputShellDisabled: {
    backgroundColor: colors.surfaceContainerLow,
    borderColor: colors.surfaceContainerHighest,
  },
  inputIcon: {
    fontSize: 16,
    marginRight: 10,
  },
  inputText: {
    flex: 1,
    fontFamily: typography.fontFamily,
    fontSize: 14,
    color: colors.onSurface,
    paddingVertical: 0,
  },
  inputTextDisabled: {
    color: colors.onSurfaceVariant,
  },
  lockGlyph: {
    fontSize: 14,
    marginLeft: 8,
  },
  genderTrack: {
    flexDirection: 'row',
    gap: 4,
    padding: 4,
    height: 46,
    borderRadius: 14,
    backgroundColor: colors.surfaceContainer,
    alignItems: 'center',
  },
  genderPill: {
    flex: 1,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  genderPillSelected: {
    backgroundColor: colors.surfaceContainerLowest,
    ...elevation.shadowSm,
  },
  genderPillText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightSemibold,
    fontSize: 12,
    color: colors.onSurfaceVariant,
  },
  genderPillTextSelected: {
    color: colors.primaryDark,
    fontWeight: typography.weightBold,
  },
  gpsCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    padding: 14,
    borderRadius: 12,
    backgroundColor: colors.surfaceContainerLow,
    borderWidth: 1,
    borderColor: colors.surfaceContainerHigh,
  },
  gpsInfo: {
    flex: 1,
    gap: 2,
  },
  gpsTitle: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightSemibold,
    fontSize: 13,
    color: colors.onSurface,
  },
  gpsSubtitle: {
    fontFamily: typography.fontFamily,
    fontSize: 12,
    color: colors.onSurfaceVariant,
  },
  gpsButton: {
    backgroundColor: colors.surfaceContainerLowest,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: colors.primaryFixedDim,
    minWidth: 96,
    alignItems: 'center',
  },
  gpsActionsCol: {
    gap: 6,
    alignItems: 'flex-end',
  },
  gpsSecondaryButton: {
    backgroundColor: colors.surfaceContainerLowest,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: colors.surfaceContainerHigh,
    minWidth: 96,
    alignItems: 'center',
  },
  gpsButtonText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightSemibold,
    fontSize: 12,
    color: colors.primaryContainer,
  },
  stickyFooter: {
    paddingHorizontal: 20,
    paddingTop: 14,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.surfaceContainerHigh,
    ...elevation.shadowMd,
  },
  stickyFooterHintBar: {
    paddingHorizontal: 20,
    paddingTop: 12,
    backgroundColor: colors.surfaceContainerLow,
    borderTopWidth: 1,
    borderTopColor: colors.surfaceContainerHigh,
  },
  incompleteHintText: {
    fontFamily: typography.fontFamily,
    fontSize: 12,
    lineHeight: 17,
    color: colors.onSurfaceVariant,
    textAlign: 'center',
  },
});
