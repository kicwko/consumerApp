import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  AddressFormModal,
  type AddressFormSubmitPayload,
} from '../../components/AddressFormModal';
import {
  ApartmentIcon,
  CheckIcon,
  ChevronRightIcon,
  CloseIcon,
  EditIcon,
  HomeIcon,
  LockIcon,
  LogoutIcon,
  PhoneIcon,
  ShieldCheckIcon,
  SupportIcon,
  TrashIcon,
} from '../../components/Icons';
import { captureSelfie } from '../../services/cameraService';
import {
  MAX_SAVED_ADDRESSES,
  normalizeMobileNumber,
  resolveMediaUrl,
  updateCustomerData,
  type CustomerRecord,
  type CustomerSavedAddress,
  type UpdateCustomerDataPayload,
} from '../../services/consumerApi';
import { signOutUser, type User } from '../../services/firebaseAuth';
import { colors, elevation, gradients } from '../../theme/colors';
import { typography } from '../../theme/typography';

type Props = {
  user: User;
  customer: CustomerRecord | null;
  displayName: string;
  onRefreshCustomer: () => Promise<void>;
  onCustomerUpdated?: (updated: CustomerRecord) => void;
};

function formatDisplayPhone(raw?: string | null): string {
  const digits = normalizeMobileNumber(raw || '');
  if (!digits) {
    return 'Not set';
  }
  if (/^\d{10}$/.test(digits)) {
    return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
  }
  return raw?.trim() || digits;
}

function buildUpdatePayload(
  user: User,
  customer: CustomerRecord | null,
  overrides: Partial<UpdateCustomerDataPayload>,
): UpdateCustomerDataPayload {
  const rawGender = customer?.gender;
  const gender: 'Male' | 'Female' | 'Other' =
    rawGender === 'Female' || rawGender === 'Other' ? rawGender : 'Male';

  return {
    name: customer?.name?.trim() || user.displayName?.trim() || 'Resident',
    email: customer?.email?.trim() || user.email?.trim() || '',
    mobileNumber: customer?.mobileNumber || user.phoneNumber || '',
    alternateMobile: customer?.alternateMobile ?? customer?.alternateMobileNumber,
    gender,
    dateOfBirth: customer?.dateOfBirth || '1995-01-01',
    location: {
      address: customer?.location?.address || '',
      contactName: customer?.location?.contactName,
      contactPhone: customer?.location?.contactPhone,
      lat: customer?.location?.lat,
      long: customer?.location?.long,
    },
    savedAddresses: customer?.savedAddresses,
    ...overrides,
  };
}

/**
 * Resident Account & Settings tab rendered inside the common AppHeader & AppFooter shell.
 * Shows real DB resident identity, saved society addresses, preferences, support, and Logout.
 */
export function SettingsTab({
  user,
  customer,
  displayName,
  onRefreshCustomer,
  onCustomerUpdated,
}: Props) {
  const [refreshing, setRefreshing] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [updatingPhoto, setUpdatingPhoto] = useState(false);

  // Alternate mobile editor modal
  const [altMobileModalVisible, setAltMobileModalVisible] = useState(false);
  const [altMobileInput, setAltMobileInput] = useState('');
  const [savingAltMobile, setSavingAltMobile] = useState(false);
  const [altMobileError, setAltMobileError] = useState<string | null>(null);

  // Add new address / flat modal
  const [addressModalVisible, setAddressModalVisible] = useState(false);
  const [savingAddress, setSavingAddress] = useState(false);
  const [addressError, setAddressError] = useState<string | null>(null);
  const [switchingAddressIdx, setSwitchingAddressIdx] = useState<number | null>(
    null,
  );
  const [deletingAddressIdx, setDeletingAddressIdx] = useState<number | null>(
    null,
  );

  // Privacy & Terms modal
  const [privacyModalVisible, setPrivacyModalVisible] = useState(false);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefreshCustomer();
    } finally {
      setRefreshing(false);
    }
  };

  const executeSignOut = async () => {
    setSigningOut(true);
    try {
      await signOutUser();
    } finally {
      setSigningOut(false);
    }
  };

  const handleSignOutPress = () => {
    const residenceName =
      customer?.location?.address?.split(',')[0]?.trim() || 'your residence';
    Alert.alert(
      'Logout from Kweecko',
      `Are you sure you want to log out of ${residenceName} & Kweecko?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Logout',
          style: 'destructive',
          onPress: () => {
            executeSignOut();
          },
        },
      ],
    );
  };

  const handleEditAvatar = async () => {
    if (updatingPhoto) {
      return;
    }
    setUpdatingPhoto(true);
    try {
      const captured = await captureSelfie();
      if (!captured) {
        return;
      }
      const payload = buildUpdatePayload(user, customer, {
        photo: captured.dataUrl,
      });
      const res = await updateCustomerData(user, payload, customer);
      if (res.data) {
        onCustomerUpdated?.(res.data);
      } else if (customer) {
        onCustomerUpdated?.({ ...customer, photo: captured.dataUrl });
      }
    } catch (err) {
      Alert.alert(
        'Could not update photo',
        (err as { message?: string } | null)?.message ||
          'Unable to capture or save profile photo.',
      );
    } finally {
      setUpdatingPhoto(false);
    }
  };

  const openAltMobileModal = () => {
    const existing =
      customer?.alternateMobile || customer?.alternateMobileNumber || '';
    const digitsOnly = normalizeMobileNumber(existing)
      .replace(/\D/g, '')
      .slice(0, 10);
    setAltMobileInput(digitsOnly);
    setAltMobileError(null);
    setAltMobileModalVisible(true);
  };

  const handleAltMobileChange = (value: string) => {
    setAltMobileInput(value.replace(/\D/g, '').slice(0, 10));
  };

  const handleSaveAltMobile = async () => {
    const digits = altMobileInput.replace(/\D/g, '').slice(0, 10);
    if (!/^\d{10}$/.test(digits)) {
      setAltMobileError('Please enter a valid 10-digit mobile number.');
      return;
    }
    setAltMobileError(null);
    setSavingAltMobile(true);
    try {
      const payload = buildUpdatePayload(user, customer, {
        alternateMobile: digits,
      });
      const res = await updateCustomerData(user, payload, customer);
      if (res.data) {
        onCustomerUpdated?.({
          ...res.data,
          alternateMobile: res.data.alternateMobile ?? digits,
        });
      } else if (customer) {
        onCustomerUpdated?.({
          ...customer,
          alternateMobile: digits,
        });
      }
      setAltMobileModalVisible(false);
    } catch (err) {
      setAltMobileError(
        (err as { message?: string } | null)?.message ||
          'Failed to save alternate mobile number.',
      );
    } finally {
      setSavingAltMobile(false);
    }
  };

  const addressEntries = useMemo<CustomerSavedAddress[]>(() => {
    const saved = Array.isArray(customer?.savedAddresses)
      ? customer.savedAddresses.filter(a => Boolean(a?.address?.trim()))
      : [];
    if (saved.length > 0) {
      const hasDefault = saved.some(a => a.isDefault);
      if (hasDefault) {
        return saved;
      }
      return saved.map((a, idx) => ({ ...a, isDefault: idx === 0 }));
    }
    const primary = customer?.location?.address?.trim();
    if (primary) {
      const parts = primary.split(',').map(p => p.trim()).filter(Boolean);
      return [
        {
          _id: 'primary-residence',
          label: parts[0] || 'Primary Residence',
          address: primary,
          lat: customer?.location?.lat ?? null,
          long: customer?.location?.long ?? null,
          isDefault: true,
        },
      ];
    }
    return [];
  }, [customer]);

  const handleSwitchAddress = async (targetIdx: number) => {
    const target = addressEntries[targetIdx];
    if (!target || target.isDefault || switchingAddressIdx !== null) {
      return;
    }
    const updatedList: CustomerSavedAddress[] = addressEntries.map(
      (entry, idx) => ({
        ...entry,
        isDefault: idx === targetIdx,
      }),
    );

    setSwitchingAddressIdx(targetIdx);
    try {
      const payload = buildUpdatePayload(user, customer, {
        location: {
          address: target.address || customer?.location?.address || '',
          contactName: target.contactName || target.name,
          contactPhone: target.contactPhone || target.phone,
          lat:
            typeof target.lat === 'number'
              ? target.lat
              : customer?.location?.lat,
          long:
            typeof target.long === 'number'
              ? target.long
              : customer?.location?.long,
        },
        savedAddresses: updatedList,
      });
      const res = await updateCustomerData(user, payload, customer);
      if (res.data) {
        onCustomerUpdated?.(res.data);
      } else if (customer) {
        onCustomerUpdated?.({
          ...customer,
          location: payload.location,
          savedAddresses: updatedList,
        });
      }
    } catch (err) {
      Alert.alert(
        'Could not switch address',
        (err as { message?: string } | null)?.message ||
          'Failed to update active society address.',
      );
    } finally {
      setSwitchingAddressIdx(null);
    }
  };

  const executeDeleteAddress = async (targetIdx: number) => {
    if (deletingAddressIdx !== null || switchingAddressIdx !== null) {
      return;
    }
    const target = addressEntries[targetIdx];
    if (!target) {
      return;
    }

    const remainingRaw = addressEntries.filter((_, idx) => idx !== targetIdx);
    const remaining: CustomerSavedAddress[] = remainingRaw.map((entry, idx) => ({
      ...entry,
      isDefault: remainingRaw.some(r => r.isDefault)
        ? Boolean(entry.isDefault)
        : idx === 0,
    }));

    const nextActive =
      remaining.find(a => a.isDefault) ?? remaining[0] ?? null;
    const nextLocation = nextActive
      ? {
          address: nextActive.address || '',
          contactName: nextActive.contactName || nextActive.name,
          contactPhone: nextActive.contactPhone || nextActive.phone,
          lat:
            typeof nextActive.lat === 'number' ? nextActive.lat : undefined,
          long:
            typeof nextActive.long === 'number' ? nextActive.long : undefined,
        }
      : { address: '' };

    setDeletingAddressIdx(targetIdx);
    try {
      const payload = buildUpdatePayload(user, customer, {
        ...(target.isDefault ? { location: nextLocation } : {}),
        savedAddresses: remaining,
      });
      const res = await updateCustomerData(user, payload, customer);
      if (res.data) {
        onCustomerUpdated?.({
          ...res.data,
          savedAddresses: Array.isArray(res.data.savedAddresses)
            ? res.data.savedAddresses
            : remaining,
        });
      } else if (customer) {
        onCustomerUpdated?.({
          ...customer,
          ...(target.isDefault ? { location: nextLocation } : {}),
          savedAddresses: remaining,
        });
      }
    } catch (err) {
      Alert.alert(
        'Could not delete address',
        (err as { message?: string } | null)?.message ||
          'Failed to delete saved address.',
      );
    } finally {
      setDeletingAddressIdx(null);
    }
  };

  const handleDeleteAddressPress = (targetIdx: number) => {
    const target = addressEntries[targetIdx];
    if (!target) {
      return;
    }
    const labelName =
      target.label?.trim() ||
      target.address?.split(',')[0]?.trim() ||
      'this address';
    Alert.alert(
      'Delete Address',
      `Are you sure you want to remove ${labelName}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            executeDeleteAddress(targetIdx);
          },
        },
      ],
    );
  };

  const canAddAddress = addressEntries.length < MAX_SAVED_ADDRESSES;

  const openAddAddressModal = () => {
    if (!canAddAddress) {
      return;
    }
    setAddressError(null);
    setAddressModalVisible(true);
  };

  const handleSaveNewAddress = async (formPayload: AddressFormSubmitPayload) => {
    if (addressEntries.length >= MAX_SAVED_ADDRESSES) {
      setAddressError(
        `Maximum ${MAX_SAVED_ADDRESSES} addresses allowed. Delete an address first.`,
      );
      return;
    }
    const makeDefault = addressEntries.length === 0;
    const newEntry: CustomerSavedAddress = {
      _id: `addr-${Date.now()}`,
      label: formPayload.label,
      contactName: formPayload.contactName,
      contactPhone: formPayload.contactPhone,
      address: formPayload.address,
      lat: formPayload.lat ?? null,
      long: formPayload.long ?? null,
      isDefault: makeDefault,
    };

    const nextAddresses =
      addressEntries.length === 0
        ? [newEntry]
        : [...addressEntries, newEntry];

    setAddressError(null);
    setSavingAddress(true);
    try {
      const payload = buildUpdatePayload(user, customer, {
        ...(makeDefault
          ? {
              location: {
                address: formPayload.address,
                contactName: formPayload.contactName,
                contactPhone: formPayload.contactPhone,
                lat: formPayload.lat,
                long: formPayload.long,
              },
            }
          : {}),
        savedAddresses: nextAddresses,
      });
      const res = await updateCustomerData(user, payload, customer);
      if (res.data) {
        onCustomerUpdated?.({
          ...res.data,
          savedAddresses:
            Array.isArray(res.data.savedAddresses) &&
            res.data.savedAddresses.length > 0
              ? res.data.savedAddresses
              : nextAddresses,
        });
      } else if (customer) {
        onCustomerUpdated?.({
          ...customer,
          ...(makeDefault ? { location: payload.location } : {}),
          savedAddresses: nextAddresses,
        });
      }
      setAddressModalVisible(false);
    } catch (err) {
      setAddressError(
        (err as { message?: string } | null)?.message ||
          'Failed to save new address.',
      );
    } finally {
      setSavingAddress(false);
    }
  };

  const photoUri = resolveMediaUrl(
    customer?.photo || customer?.avatar || user.photoURL,
  );
  const emailDisplay =
    customer?.email?.trim() || user.email?.trim() || 'Email not linked';
  const primaryPhoneRaw = customer?.mobileNumber || user.phoneNumber || '';
  const primaryPhoneDisplay = formatDisplayPhone(primaryPhoneRaw);
  const altMobileRaw =
    customer?.alternateMobile || customer?.alternateMobileNumber || '';
  const altMobileDisplay = altMobileRaw
    ? formatDisplayPhone(altMobileRaw)
    : 'Not added yet';

  const primaryAddressBanner = useMemo(() => {
    const addr = customer?.location?.address?.trim();
    if (!addr) {
      return 'Society address not set';
    }
    const parts = addr.split(',').map(p => p.trim()).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0]} • ${parts.slice(1).join(', ')}`;
    }
    return addr;
  }, [customer]);

  const isResidentVerified =
    customer?.isVerified !== false &&
    (customer?.customerStatus || customer?.status || 'Active')
      .trim()
      .toLowerCase() === 'active';

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      testID="settings-screen"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={handleRefresh}
          colors={[colors.primary]}
          tintColor={colors.primary}
        />
      }>
      {/* Profile Header Card */}
      <View style={styles.profileCard} testID="settings-profile-card">
        <View style={styles.profileGlowBlob} pointerEvents="none" />

        <View style={styles.profileTopRow}>
          {/* Avatar with Edit Badge */}
          <View style={styles.avatarWrap}>
            <View style={styles.avatarCircle}>
              {photoUri ? (
                <Image source={{ uri: photoUri }} style={styles.avatarImage} />
              ) : (
                <Text style={styles.avatarInitial}>
                  {displayName.charAt(0).toUpperCase()}
                </Text>
              )}
            </View>
            <TouchableOpacity
              testID="settings-edit-avatar-btn"
              style={styles.editAvatarBadge}
              onPress={handleEditAvatar}
              disabled={updatingPhoto}
              activeOpacity={0.85}
              accessibilityLabel="Change Profile Photo">
              {updatingPhoto ? (
                <ActivityIndicator color={colors.white} size="small" />
              ) : (
                <EditIcon color={colors.white} size={11} />
              )}
            </TouchableOpacity>
          </View>

          {/* User Details */}
          <View style={styles.profileInfoCol}>
            <View style={styles.nameVerifiedRow}>
              <Text style={styles.profileName} numberOfLines={1}>
                {displayName}
              </Text>
              {isResidentVerified ? (
                <View style={styles.verifiedCircleBadge}>
                  <CheckIcon color={colors.white} size={10} />
                </View>
              ) : null}
            </View>
            <Text style={styles.profileEmail} numberOfLines={1}>
              {emailDisplay}
            </Text>

            <View style={styles.phoneBadgePill}>
              <PhoneIcon color={colors.primary} size={12} />
              <Text style={styles.phoneBadgeText}>{primaryPhoneDisplay}</Text>
              {primaryPhoneRaw ? (
                <>
                  <View style={styles.verifiedDot} />
                  <Text style={styles.phoneVerifiedText}>Verified</Text>
                </>
              ) : null}
            </View>
          </View>
        </View>

        {/* Society Resident Badge Banner */}
        <View style={styles.ownershipBanner}>
          <View style={styles.ownershipIconCircle}>
            <ApartmentIcon color={colors.primary} size={16} />
          </View>
          <View style={styles.ownershipTextCol}>
            <Text style={styles.ownershipOverline}>
              VERIFIED OWNERSHIP
              {customer?.consumerID ? ` • ${customer.consumerID}` : ''}
            </Text>
            <Text style={styles.ownershipAddress} numberOfLines={1}>
              {primaryAddressBanner}
            </Text>
          </View>
          <ShieldCheckIcon color={colors.outline} size={17} />
        </View>
      </View>

      {/* Section: Account & Addresses */}
      <View style={styles.sectionBlock}>
        <Text style={styles.sectionHeading}>ACCOUNT &amp; ADDRESSES</Text>

        {/* Alternate Mobile Card */}
        <View style={styles.altMobileCard}>
          <View style={styles.altMobileLeft}>
            <View style={styles.altMobileIconBox}>
              <PhoneIcon color={colors.primary} size={18} />
            </View>
            <View style={styles.altMobileTextCol}>
              <Text style={styles.altMobileLabel}>Alternate Mobile Number</Text>
              <Text style={styles.altMobileValue} numberOfLines={1}>
                {altMobileDisplay}
              </Text>
            </View>
          </View>
          <TouchableOpacity
            testID="settings-edit-alt-mobile-btn"
            style={styles.inlineEditBtn}
            onPress={openAltMobileModal}
            activeOpacity={0.85}>
            <EditIcon color={colors.white} size={12} />
            <Text style={styles.inlineEditBtnText}>Edit</Text>
          </TouchableOpacity>
        </View>

        {/* Saved Addresses Container */}
        <View style={styles.addressesCard} testID="settings-saved-addresses-card">
          <View style={styles.addressesHeaderRow}>
            <Text style={styles.addressesCardTitle}>
              Saved Society Flats &amp; Addresses
            </Text>
            <Text style={styles.addressesCountText}>
              {addressEntries.length} / {MAX_SAVED_ADDRESSES}{' '}
              {addressEntries.length === 1 ? 'Location' : 'Locations'}
            </Text>
          </View>

          {addressEntries.length === 0 ? (
            <Text style={styles.emptyAddressesText}>
              No saved addresses yet. Add your society flat below.
            </Text>
          ) : (
            addressEntries.map((addr, idx) => {
              const isDefault = Boolean(addr.isDefault);
              const isSwitching = switchingAddressIdx === idx;
              const titleText =
                addr.label?.trim() ||
                addr.address?.split(',')[0]?.trim() ||
                'Residence';
              const subtitleText =
                addr.address?.trim() ||
                [addr.flat, addr.street, addr.city, addr.state]
                  .filter(Boolean)
                  .join(', ');

              return (
                <View
                  key={addr._id || `${titleText}-${idx}`}
                  testID={`settings-address-item-${idx}`}
                  style={[
                    styles.addressItemRow,
                    isDefault
                      ? styles.addressItemDefault
                      : styles.addressItemSecondary,
                  ]}>
                  <View
                    style={[
                      styles.addressItemIconCircle,
                      isDefault
                        ? styles.addressIconCircleDefault
                        : styles.addressIconCircleSecondary,
                    ]}>
                    <HomeIcon
                      color={isDefault ? colors.white : colors.onSurfaceVariant}
                      size={16}
                      filled={isDefault}
                    />
                  </View>

                  <View style={styles.addressItemTextCol}>
                    <View style={styles.addressItemTitleRow}>
                      <Text style={styles.addressItemTitle} numberOfLines={1}>
                        {titleText}
                      </Text>
                      {isDefault ? (
                        <View style={styles.defaultBadge}>
                          <Text style={styles.defaultBadgeText}>DEFAULT</Text>
                        </View>
                      ) : null}
                    </View>
                    {subtitleText ? (
                      <Text style={styles.addressItemSub} numberOfLines={2}>
                        {subtitleText}
                      </Text>
                    ) : null}
                    {addr.contactName || addr.name || addr.contactPhone || addr.phone ? (
                      <Text style={styles.addressContactMeta} numberOfLines={1}>
                        Attending:{' '}
                        {[
                          addr.contactName || addr.name,
                          addr.contactPhone || addr.phone
                            ? formatDisplayPhone(
                                addr.contactPhone || addr.phone,
                              )
                            : '',
                        ]
                          .filter(Boolean)
                          .join(' • ')}
                      </Text>
                    ) : null}
                    {typeof addr.lat === 'number' &&
                    typeof addr.long === 'number' ? (
                      <Text style={styles.addressCoordsMeta} numberOfLines={1}>
                        Pinned: {addr.lat.toFixed(5)}, {addr.long.toFixed(5)}
                      </Text>
                    ) : null}
                  </View>

                  {isDefault ? (
                    <View style={styles.defaultCheckBadge}>
                      <CheckIcon color={colors.white} size={10} />
                    </View>
                  ) : (
                    <View style={styles.addressActionsRow}>
                      <TouchableOpacity
                        testID={`settings-switch-address-${idx}`}
                        style={styles.switchAddressBtn}
                        onPress={() => handleSwitchAddress(idx)}
                        disabled={isSwitching || deletingAddressIdx === idx}
                        activeOpacity={0.8}>
                        {isSwitching ? (
                          <ActivityIndicator color={colors.white} size="small" />
                        ) : (
                          <Text style={styles.switchAddressText}>Switch</Text>
                        )}
                      </TouchableOpacity>
                      <TouchableOpacity
                        testID={`settings-delete-address-${idx}`}
                        accessibilityLabel="Delete Address"
                        style={styles.deleteAddressBtn}
                        onPress={() => handleDeleteAddressPress(idx)}
                        disabled={isSwitching || deletingAddressIdx === idx}
                        activeOpacity={0.8}>
                        {deletingAddressIdx === idx ? (
                          <ActivityIndicator color={colors.error} size="small" />
                        ) : (
                          <TrashIcon color={colors.error} size={15} />
                        )}
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              );
            })
          )}

          {canAddAddress ? (
            <TouchableOpacity
              testID="settings-add-address-btn"
              style={styles.addAddressBtn}
              onPress={openAddAddressModal}
              activeOpacity={0.85}>
              <View style={styles.addPlusCircle}>
                <Text style={styles.addPlusGlyph}>+</Text>
              </View>
              <Text style={styles.addAddressBtnText}>
                Add New Address / Flat
              </Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      {/* Section: Preferences & Security */}
      <View style={styles.sectionBlock}>
        <Text style={styles.sectionHeading}>PREFERENCES &amp; SECURITY</Text>

        <View style={styles.prefsCard}>
          {/* Society Support Hotline */}
          <TouchableOpacity
            testID="settings-support-row"
            style={[styles.prefRow, styles.prefRowDivider]}
            onPress={() => {
              Linking.openURL('tel:1800594256').catch(() => {});
            }}
            activeOpacity={0.75}>
            <View style={styles.prefLeft}>
              <View style={[styles.prefIconCircle, styles.prefIconNeutralBg]}>
                <SupportIcon color={colors.onSurface} size={18} />
              </View>
              <View style={styles.prefTextCol}>
                <Text style={styles.prefTitle}>Society Support Hotline</Text>
                <Text style={styles.prefSubTeal}>1800-KWICKO-GATE</Text>
              </View>
            </View>
            <PhoneIcon color={colors.secondary} size={16} />
          </TouchableOpacity>

          {/* Privacy Policy & Resident Terms */}
          <TouchableOpacity
            testID="settings-privacy-row"
            style={styles.prefRow}
            onPress={() => setPrivacyModalVisible(true)}
            activeOpacity={0.75}>
            <View style={styles.prefLeft}>
              <View style={[styles.prefIconCircle, styles.prefIconNeutralBg]}>
                <ShieldCheckIcon color={colors.onSurface} size={18} />
              </View>
              <View style={styles.prefTextCol}>
                <Text style={styles.prefTitle}>
                  Privacy Policy &amp; Resident Terms
                </Text>
                <Text style={styles.prefSub}>
                  Digital society bylaws compliant
                </Text>
              </View>
            </View>
            <ChevronRightIcon color={colors.outline} size={16} />
          </TouchableOpacity>
        </View>
      </View>

      {/* Section: Logout CTA & App Info */}
      <View style={styles.logoutSection}>
        <TouchableOpacity
          testID="settings-sign-out-btn"
          style={styles.logoutButton}
          onPress={handleSignOutPress}
          disabled={signingOut}
          activeOpacity={0.85}>
          {signingOut ? (
            <ActivityIndicator color={colors.error} size="small" />
          ) : (
            <>
              <LogoutIcon color={colors.error} size={18} />
              <Text style={styles.logoutButtonText}>Logout from Kweecko</Text>
            </>
          )}
        </TouchableOpacity>

        <View style={styles.versionInfoBlock}>
          <View style={styles.versionBadgeRow}>
            <LockIcon color={colors.primary} size={12} />
            <Text style={styles.versionTitle}>
              Kweecko Consumer App v2.0.1
            </Text>
          </View>
          <Text style={styles.versionSubtitle}>
            256-bit Gatepass Encryption • Secure Resident Node
          </Text>
        </View>
      </View>

      {/* Edit Alternate Mobile Modal */}
      <Modal
        visible={altMobileModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setAltMobileModalVisible(false)}>
        <View style={styles.modalBackdrop}>
          <Pressable
            style={styles.modalDismissLayer}
            onPress={() => setAltMobileModalVisible(false)}
          />
          <View style={styles.modalCard} testID="settings-alt-mobile-modal">
            <View style={styles.modalHeaderRow}>
              <Text style={styles.modalTitle}>Alternate Mobile Number</Text>
              <TouchableOpacity
                onPress={() => setAltMobileModalVisible(false)}
                style={styles.modalCloseBtn}>
                <CloseIcon color={colors.onSurface} size={16} />
              </TouchableOpacity>
            </View>
            <Text style={styles.modalDesc}>
              Add a secondary family or emergency contact number for gatepass
              delivery updates.
            </Text>
            <TextInput
              testID="settings-alt-mobile-input"
              style={styles.modalInput}
              value={altMobileInput}
              onChangeText={handleAltMobileChange}
              placeholder="Enter 10-digit mobile number"
              placeholderTextColor={colors.outline}
              keyboardType="number-pad"
              maxLength={10}
            />
            {altMobileError ? (
              <Text style={styles.modalErrorText}>{altMobileError}</Text>
            ) : null}
            <View style={styles.modalActionsRow}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setAltMobileModalVisible(false)}
                disabled={savingAltMobile}>
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                testID="settings-save-alt-mobile-btn"
                style={styles.modalSaveBtn}
                onPress={handleSaveAltMobile}
                disabled={savingAltMobile}>
                {savingAltMobile ? (
                  <ActivityIndicator color={colors.white} size="small" />
                ) : (
                  <Text style={styles.modalSaveText}>Save Number</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Add New Address / Flat Modal with Name, Phone, Auto GPS & Map Pin Picker */}
      <AddressFormModal
        visible={addressModalVisible}
        defaultContactName={customer?.name || displayName}
        defaultContactPhone={customer?.mobileNumber || user.phoneNumber || ''}
        initialLat={null}
        initialLong={null}
        saving={savingAddress}
        externalError={addressError}
        onClose={() => setAddressModalVisible(false)}
        onSave={handleSaveNewAddress}
      />

      {/* Privacy & Resident Terms Modal */}
      <Modal
        visible={privacyModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setPrivacyModalVisible(false)}>
        <View style={styles.modalBackdrop}>
          <Pressable
            style={styles.modalDismissLayer}
            onPress={() => setPrivacyModalVisible(false)}
          />
          <View style={styles.modalCard}>
            <View style={styles.modalHeaderRow}>
              <Text style={styles.modalTitle}>
                Privacy Policy &amp; Resident Terms
              </Text>
              <TouchableOpacity
                onPress={() => setPrivacyModalVisible(false)}
                style={styles.modalCloseBtn}>
                <CloseIcon color={colors.onSurface} size={16} />
              </TouchableOpacity>
            </View>
            <Text style={styles.modalDesc}>
              Your resident profile, GPS coordinates, and booking details are
              encrypted and used only to verify society entry and fulfill home
              service bookings.
            </Text>
            <TouchableOpacity
              style={styles.modalSaveBtn}
              onPress={() => setPrivacyModalVisible(false)}>
              <Text style={styles.modalSaveText}>Got It</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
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
    paddingTop: 12,
    paddingBottom: 28,
    gap: 16,
  },
  // Profile Header Card
  profileCard: {
    position: 'relative',
    backgroundColor: colors.surfaceContainerLowest,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.surfaceContainer,
    overflow: 'hidden',
    ...elevation.shadowSm,
  },
  profileGlowBlob: {
    position: 'absolute',
    top: -36,
    right: -36,
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: 'rgba(79, 70, 229, 0.08)',
  },
  profileTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 14,
  },
  avatarWrap: {
    position: 'relative',
    flexShrink: 0,
  },
  avatarCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.surfaceContainerLow,
    borderWidth: 2,
    borderColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    ...elevation.shadowSm,
  },
  avatarImage: {
    width: 64,
    height: 64,
  },
  avatarInitial: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 24,
    color: colors.primary,
  },
  editAvatarBadge: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: gradients.buttonBackground,
    backgroundImage: gradients.primaryCss,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.white,
    ...elevation.shadowSm,
  },
  profileInfoCol: {
    flex: 1,
    minWidth: 0,
  },
  nameVerifiedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  profileName: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 18,
    color: colors.onSurface,
    flexShrink: 1,
  },
  verifiedCircleBadge: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#00C49F',
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileEmail: {
    fontFamily: typography.fontFamily,
    fontSize: 13,
    color: colors.onSurfaceVariant,
    marginTop: 2,
  },
  phoneBadgePill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: colors.surfaceContainerLow,
    borderWidth: 1,
    borderColor: colors.surfaceContainer,
  },
  phoneBadgeText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightSemibold,
    fontSize: 12,
    color: colors.onSurface,
  },
  verifiedDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#00C49F',
  },
  phoneVerifiedText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightSemibold,
    fontSize: 11,
    color: colors.secondary,
  },
  ownershipBanner: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.surfaceContainerLow,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: colors.surfaceContainer,
  },
  ownershipIconCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(79, 70, 229, 0.10)',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  ownershipTextCol: {
    flex: 1,
    minWidth: 0,
  },
  ownershipOverline: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 10,
    letterSpacing: 0.6,
    color: colors.primary,
  },
  ownershipAddress: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightSemibold,
    fontSize: 13,
    color: colors.onSurface,
    marginTop: 1,
  },
  // Sections
  sectionBlock: {
    gap: 8,
  },
  sectionHeading: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 11,
    letterSpacing: 0.7,
    color: colors.onSurfaceVariant,
    paddingHorizontal: 4,
  },
  // Alternate Mobile
  altMobileCard: {
    backgroundColor: colors.surfaceContainerLowest,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.surfaceContainer,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    ...elevation.shadowSm,
  },
  altMobileLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  altMobileIconBox: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surfaceContainerLow,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  altMobileTextCol: {
    flex: 1,
    minWidth: 0,
  },
  altMobileLabel: {
    fontFamily: typography.fontFamily,
    fontSize: 12,
    color: colors.onSurfaceVariant,
  },
  altMobileValue: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightSemibold,
    fontSize: 15,
    color: colors.onSurface,
    marginTop: 1,
  },
  inlineEditBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: gradients.buttonBackground,
    backgroundImage: gradients.primaryCss,
    flexShrink: 0,
    ...elevation.shadowSm,
  },
  inlineEditBtnText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightSemibold,
    fontSize: 12,
    color: colors.white,
  },
  // Saved Addresses
  addressesCard: {
    backgroundColor: colors.surfaceContainerLowest,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.surfaceContainer,
    gap: 10,
    ...elevation.shadowSm,
  },
  addressesHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  addressesCardTitle: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightSemibold,
    fontSize: 13,
    color: colors.onSurface,
    flexShrink: 1,
  },
  addressesCountText: {
    fontFamily: typography.fontFamily,
    fontSize: 11,
    color: colors.outline,
  },
  emptyAddressesText: {
    fontFamily: typography.fontFamily,
    fontSize: 12.5,
    color: colors.onSurfaceVariant,
    paddingVertical: 6,
  },
  addressItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.surfaceContainer,
  },
  addressItemDefault: {
    backgroundColor: colors.surfaceContainerLow,
  },
  addressItemSecondary: {
    backgroundColor: colors.surfaceContainerLowest,
  },
  addressItemIconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  addressIconCircleDefault: {
    backgroundColor: '#00C49F',
    ...elevation.shadowSm,
  },
  addressIconCircleSecondary: {
    backgroundColor: colors.surfaceContainerLow,
  },
  addressItemTextCol: {
    flex: 1,
    minWidth: 0,
  },
  addressItemTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  addressItemTitle: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightSemibold,
    fontSize: 13,
    color: colors.onSurface,
    flexShrink: 1,
  },
  defaultBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: 'rgba(0, 196, 159, 0.16)',
  },
  defaultBadgeText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 9.5,
    color: colors.secondary,
  },
  addressItemSub: {
    fontFamily: typography.fontFamily,
    fontSize: 12,
    color: colors.onSurfaceVariant,
    marginTop: 2,
  },
  addressContactMeta: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightSemibold,
    fontSize: 11.5,
    color: colors.primaryDark,
    marginTop: 3,
  },
  addressCoordsMeta: {
    fontFamily: typography.fontFamily,
    fontSize: 11,
    color: colors.secondary,
    marginTop: 1,
  },
  defaultCheckBadge: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#00C49F',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  switchAddressBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: gradients.buttonBackground,
    backgroundImage: gradients.primaryCss,
    flexShrink: 0,
    ...elevation.shadowSm,
  },
  addressActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  deleteAddressBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.errorContainer,
    borderWidth: 1,
    borderColor: 'rgba(186, 26, 26, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  switchAddressText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightSemibold,
    fontSize: 12,
    color: colors.white,
  },
  addAddressBtn: {
    height: 44,
    borderRadius: 999,
    backgroundColor: gradients.buttonBackground,
    backgroundImage: gradients.primaryCss,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    ...elevation.shadowSm,
  },
  addPlusCircle: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addPlusGlyph: {
    color: colors.white,
    fontSize: 13,
    fontWeight: typography.weightBold,
    lineHeight: 15,
  },
  addAddressBtnText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightSemibold,
    fontSize: 13.5,
    color: colors.white,
  },
  // Preferences & Security
  prefsCard: {
    backgroundColor: colors.surfaceContainerLowest,
    borderRadius: 16,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: colors.surfaceContainer,
    ...elevation.shadowSm,
  },
  prefRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    paddingVertical: 12,
    gap: 10,
  },
  prefRowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(234, 237, 255, 0.7)',
  },
  prefLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  prefIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  prefIconNeutralBg: {
    backgroundColor: colors.surfaceContainerLow,
  },
  prefTextCol: {
    flex: 1,
    minWidth: 0,
  },
  prefTitle: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightSemibold,
    fontSize: 13,
    color: colors.onSurface,
  },
  prefSub: {
    fontFamily: typography.fontFamily,
    fontSize: 12,
    color: colors.onSurfaceVariant,
    marginTop: 1,
  },
  prefSubTeal: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightSemibold,
    fontSize: 12,
    color: colors.secondary,
    marginTop: 1,
  },
  // Logout CTA & Version
  logoutSection: {
    alignItems: 'center',
    gap: 10,
    marginTop: 2,
  },
  logoutButton: {
    width: '100%',
    height: 48,
    borderRadius: 999,
    backgroundColor: colors.errorContainer,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  logoutButtonText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightSemibold,
    fontSize: 14,
    color: colors.error,
  },
  versionInfoBlock: {
    alignItems: 'center',
    gap: 2,
    paddingTop: 2,
  },
  versionBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  versionTitle: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightSemibold,
    fontSize: 11,
    color: colors.onSurfaceVariant,
  },
  versionSubtitle: {
    fontFamily: typography.fontFamily,
    fontSize: 11,
    color: colors.outline,
  },
  // Modals
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(19, 27, 46, 0.45)',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  modalDismissLayer: {
    ...StyleSheet.absoluteFill,
  },
  modalCard: {
    backgroundColor: colors.surfaceContainerLowest,
    borderRadius: 20,
    padding: 18,
    gap: 12,
    ...elevation.shadowLg,
  },
  modalHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  modalTitle: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 16,
    color: colors.onSurface,
    flex: 1,
  },
  modalCloseBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.surfaceContainerLow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalDesc: {
    fontFamily: typography.fontFamily,
    fontSize: 13,
    lineHeight: 19,
    color: colors.onSurfaceVariant,
  },
  modalInput: {
    borderWidth: 1,
    borderColor: colors.surfaceContainerHigh,
    backgroundColor: colors.surfaceContainerLow,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: typography.fontFamily,
    fontSize: 14,
    color: colors.onSurface,
  },
  modalErrorText: {
    fontFamily: typography.fontFamily,
    fontSize: 12,
    fontWeight: typography.weightSemibold,
    color: colors.error,
  },
  modalActionsRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 4,
  },
  modalCancelBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: colors.surfaceContainerLow,
  },
  modalCancelText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightSemibold,
    fontSize: 13,
    color: colors.onSurfaceVariant,
  },
  modalSaveBtn: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: gradients.buttonBackground,
    backgroundImage: gradients.primaryCss,
    alignItems: 'center',
    justifyContent: 'center',
    ...elevation.shadowSm,
  },
  modalSaveText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 13,
    color: colors.white,
  },
});
