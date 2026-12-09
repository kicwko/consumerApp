import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  formatGeocodeAddress,
  normalizeMobileNumber,
  reverseGeocode,
} from '../services/consumerApi';
import { getCurrentLocation } from '../services/locationService';
import { colors, elevation, gradients } from '../theme/colors';
import { typography } from '../theme/typography';
import { CloseIcon, LocationPinIcon } from './Icons';
import {
  MapPinPickerModal,
  type PinnedLocationResult,
} from './MapPinPickerModal';

export type AddressFormSubmitPayload = {
  label: string;
  contactName: string;
  contactPhone: string;
  address: string;
  lat?: number;
  long?: number;
};

type Props = {
  visible: boolean;
  title?: string;
  defaultContactName?: string;
  defaultContactPhone?: string;
  initialLabel?: string;
  initialAddress?: string;
  initialLat?: number | null;
  initialLong?: number | null;
  saving?: boolean;
  externalError?: string | null;
  onClose: () => void;
  onSave: (payload: AddressFormSubmitPayload) => Promise<void> | void;
};

/**
 * Shared Add/Edit Address modal requiring Complete Address, Attending Person Name,
 * 10-digit Phone Number, and providing a "Pin Address on Map" drag-and-drop map picker
 * plus Current GPS auto-fill using GET /api/location/geocode.
 */
export function AddressFormModal({
  visible,
  title = 'Add New Address / Flat',
  defaultContactName = '',
  defaultContactPhone = '',
  initialLabel = '',
  initialAddress = '',
  initialLat = null,
  initialLong = null,
  saving = false,
  externalError = null,
  onClose,
  onSave,
}: Props) {
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [label, setLabel] = useState('');
  const [address, setAddress] = useState('');
  const [coords, setCoords] = useState<{ lat?: number; long?: number }>({});
  const [mapPickerVisible, setMapPickerVisible] = useState(false);
  const [detectingGps, setDetectingGps] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const addressEditedRef = useRef(false);

  useEffect(() => {
    if (!visible) {
      return;
    }
    const cleanPhone = normalizeMobileNumber(defaultContactPhone)
      .replace(/\D/g, '')
      .slice(0, 10);
    setContactName(defaultContactName.trim());
    setContactPhone(cleanPhone);
    setLabel(initialLabel.trim());
    setAddress(initialAddress.trim());
    addressEditedRef.current = Boolean(initialAddress.trim());

    const hasValidInitialCoords =
      typeof initialLat === 'number' &&
      Number.isFinite(initialLat) &&
      initialLat !== 0 &&
      typeof initialLong === 'number' &&
      Number.isFinite(initialLong) &&
      initialLong !== 0;

    setCoords({
      lat: hasValidInitialCoords ? (initialLat as number) : undefined,
      long: hasValidInitialCoords ? (initialLong as number) : undefined,
    });
    setLocalError(null);
    setMapPickerVisible(false);

    if (hasValidInitialCoords) {
      return;
    }

    let cancelled = false;
    setDetectingGps(true);
    getCurrentLocation()
      .then(async gps => {
        if (cancelled) {
          return;
        }
        const lat = Number(gps.latitude.toFixed(6));
        const long = Number(gps.longitude.toFixed(6));
        setCoords({ lat, long });

        const geo = await reverseGeocode(lat, long);
        const resolved = formatGeocodeAddress(geo);
        if (!cancelled && resolved && !addressEditedRef.current) {
          setAddress(resolved);
        }
      })
      .catch(() => {
        // Non-fatal on auto-detect; user can tap "Use Current GPS" or "Pin Address on Map".
      })
      .finally(() => {
        if (!cancelled) {
          setDetectingGps(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    visible,
    defaultContactName,
    defaultContactPhone,
    initialLabel,
    initialAddress,
    initialLat,
    initialLong,
  ]);

  const handlePhoneChange = (text: string) => {
    setContactPhone(text.replace(/\D/g, '').slice(0, 10));
  };

  const handleDetectCurrentGps = async () => {
    setLocalError(null);
    setDetectingGps(true);
    try {
      const gps = await getCurrentLocation();
      const lat = Number(gps.latitude.toFixed(6));
      const long = Number(gps.longitude.toFixed(6));
      setCoords({ lat, long });

      const geo = await reverseGeocode(lat, long);
      const resolved = formatGeocodeAddress(geo);
      if (resolved) {
        addressEditedRef.current = true;
        setAddress(resolved);
      } else {
        setLocalError(
          'Coordinates captured. Please enter the complete address.',
        );
      }
    } catch (err) {
      setLocalError(
        (err as { message?: string } | null)?.message ||
          'Current GPS location unavailable.',
      );
    } finally {
      setDetectingGps(false);
    }
  };

  const handleConfirmMapPin = (pinned: PinnedLocationResult) => {
    setCoords({ lat: pinned.lat, long: pinned.long });
    if (pinned.address.trim()) {
      addressEditedRef.current = true;
      setAddress(pinned.address.trim());
    }
    setLocalError(null);
    setMapPickerVisible(false);
  };

  const handleSubmit = async () => {
    const cleanName = contactName.trim();
    const cleanPhone = contactPhone.replace(/\D/g, '').slice(0, 10);
    const cleanAddress = address.trim();

    if (!cleanName) {
      setLocalError('Please enter the name of the person attending the agent.');
      return;
    }
    if (!/^\d{10}$/.test(cleanPhone)) {
      setLocalError('Please enter a valid 10-digit attending phone number.');
      return;
    }
    if (!cleanAddress) {
      setLocalError('Please enter the complete address.');
      return;
    }

    setLocalError(null);
    const cleanLabel =
      label.trim() || cleanAddress.split(',')[0]?.trim() || 'Saved Residence';

    await onSave({
      label: cleanLabel,
      contactName: cleanName,
      contactPhone: cleanPhone,
      address: cleanAddress,
      lat: coords.lat,
      long: coords.long,
    });
  };

  const errorText = localError || externalError;
  const hasCoords =
    typeof coords.lat === 'number' && typeof coords.long === 'number';

  return (
    <>
      <Modal
        visible={visible && !mapPickerVisible}
        transparent
        animationType="fade"
        onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={styles.dismissLayer} onPress={onClose} />
        <View style={styles.card} testID="address-form-modal">
          <View style={styles.headerRow}>
            <Text style={styles.title}>{title}</Text>
            <TouchableOpacity
              testID="address-form-close-btn"
              onPress={onClose}
              style={styles.closeBtn}>
              <CloseIcon color={colors.onSurface} size={16} />
            </TouchableOpacity>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollBody}
            keyboardShouldPersistTaps="handled">
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>
                Attending Person Name <Text style={styles.reqMark}>*</Text>
              </Text>
              <TextInput
                testID="address-contact-name-input"
                style={styles.input}
                value={contactName}
                onChangeText={setContactName}
                placeholder="Name of person receiving the agent"
                placeholderTextColor={colors.outline}
              />
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>
                Attending Phone Number (10 digits){' '}
                <Text style={styles.reqMark}>*</Text>
              </Text>
              <TextInput
                testID="address-contact-phone-input"
                style={styles.input}
                value={contactPhone}
                onChangeText={handlePhoneChange}
                placeholder="10-digit mobile number"
                placeholderTextColor={colors.outline}
                keyboardType="number-pad"
                maxLength={10}
              />
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>Flat / Label (Optional)</Text>
              <TextInput
                testID="address-label-input"
                style={styles.input}
                value={label}
                onChangeText={setLabel}
                placeholder="e.g. Tower B Flat 804, Parents Home"
                placeholderTextColor={colors.outline}
              />
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>
                Complete Address <Text style={styles.reqMark}>*</Text>
              </Text>
              <TextInput
                testID="address-complete-input"
                style={[styles.input, styles.inputMultiline]}
                value={address}
                onChangeText={text => {
                  addressEditedRef.current = true;
                  setAddress(text);
                }}
                placeholder="House/Flat No., Building, Street, Sector, City, Pincode"
                placeholderTextColor={colors.outline}
                multiline
              />
            </View>

            {/* Pin Location on Map Link + Current GPS */}
            <View style={styles.pinSection}>
              <View style={styles.pinActionsRow}>
                <TouchableOpacity
                  testID="address-open-map-pin-btn"
                  style={styles.pinMapLinkBtn}
                  onPress={() => setMapPickerVisible(true)}
                  activeOpacity={0.85}>
                  <LocationPinIcon color={colors.primary} size={15} />
                  <Text style={styles.pinMapLinkText}>
                    Pin Address on Map
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  testID="address-use-gps-btn"
                  style={styles.gpsBtn}
                  onPress={handleDetectCurrentGps}
                  disabled={detectingGps || saving}
                  activeOpacity={0.85}>
                  {detectingGps ? (
                    <ActivityIndicator color={colors.primary} size="small" />
                  ) : (
                    <Text style={styles.gpsBtnText}>Use Current GPS</Text>
                  )}
                </TouchableOpacity>
              </View>

              <View style={styles.coordsBanner} testID="address-pinned-coords">
                <Text style={styles.coordsText}>
                  {hasCoords
                    ? `Pinned Lat/Lng: ${coords.lat!.toFixed(6)}, ${coords.long!.toFixed(6)}`
                    : 'Far from current location? Tap "Pin Address on Map" to drag & drop to that area.'}
                </Text>
              </View>
            </View>

            {errorText ? (
              <Text style={styles.errorText}>{errorText}</Text>
            ) : null}

            <View style={styles.footerRow}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={onClose}
                disabled={saving}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                testID="address-save-btn"
                style={styles.saveBtn}
                onPress={handleSubmit}
                disabled={saving}
                activeOpacity={0.9}>
                {saving ? (
                  <ActivityIndicator color={colors.white} size="small" />
                ) : (
                  <Text style={styles.saveBtnText}>Save Address</Text>
                )}
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </View>
      </Modal>

      <MapPinPickerModal
        visible={visible && mapPickerVisible}
        initialLat={coords.lat ?? initialLat}
        initialLong={coords.long ?? initialLong}
        onClose={() => setMapPickerVisible(false)}
        onConfirmPin={handleConfirmMapPin}
      />
    </>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(19, 27, 46, 0.5)',
    justifyContent: 'center',
    paddingHorizontal: 16,
    paddingVertical: 24,
  },
  dismissLayer: {
    ...StyleSheet.absoluteFill,
  },
  card: {
    backgroundColor: colors.surfaceContainerLowest,
    borderRadius: 20,
    padding: 18,
    maxHeight: '90%',
    ...elevation.shadowLg,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 12,
  },
  title: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 16.5,
    color: colors.onSurface,
    flex: 1,
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.surfaceContainerLow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollBody: {
    gap: 11,
  },
  fieldGroup: {
    gap: 4,
  },
  fieldLabel: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightSemibold,
    fontSize: 12,
    color: colors.onSurfaceVariant,
  },
  reqMark: {
    color: colors.error,
  },
  input: {
    borderWidth: 1,
    borderColor: colors.surfaceContainerHigh,
    backgroundColor: colors.surfaceContainerLow,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontFamily: typography.fontFamily,
    fontSize: 13.5,
    color: colors.onSurface,
  },
  inputMultiline: {
    minHeight: 68,
    textAlignVertical: 'top',
  },
  pinSection: {
    gap: 6,
    marginTop: 2,
  },
  pinActionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  pinMapLinkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: colors.primaryFixed,
    borderWidth: 1,
    borderColor: colors.primaryFixedDim,
  },
  pinMapLinkText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 12,
    color: colors.primaryDark,
  },
  gpsBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: colors.surfaceContainerLow,
    borderWidth: 1,
    borderColor: colors.surfaceContainerHigh,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gpsBtnText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightSemibold,
    fontSize: 12,
    color: colors.primary,
  },
  coordsBanner: {
    backgroundColor: colors.surfaceContainerLow,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: colors.surfaceContainer,
  },
  coordsText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightSemibold,
    fontSize: 11.5,
    color: colors.onSurfaceVariant,
  },
  errorText: {
    fontFamily: typography.fontFamily,
    fontSize: 12,
    fontWeight: typography.weightSemibold,
    color: colors.error,
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 4,
  },
  cancelBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: colors.surfaceContainerLow,
  },
  cancelBtnText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightSemibold,
    fontSize: 13,
    color: colors.onSurfaceVariant,
  },
  saveBtn: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: gradients.buttonBackground,
    backgroundImage: gradients.primaryCss,
    alignItems: 'center',
    justifyContent: 'center',
    ...elevation.shadowSm,
  },
  saveBtnText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 13,
    color: colors.white,
  },
});
