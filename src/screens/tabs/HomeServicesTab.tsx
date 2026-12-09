import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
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
import { AddressFormModal, type AddressFormSubmitPayload } from '../../components/AddressFormModal';
import { type SelectedServiceItem } from '../../components/SubServiceSheet';
import {
  ArrowForwardIcon,
  ChevronDownIcon,
  CloseIcon,
  LocationPinIcon,
  ShieldCheckIcon,
  SwapIcon,
} from '../../components/Icons';
import {
  formatGeocodeAddress,
  MAX_SAVED_ADDRESSES,
  reverseGeocode,
  updateCustomerData,
  type CustomerRecord,
  type ServiceCategory,
} from '../../services/consumerApi';
import type { User } from '../../services/firebaseAuth';
import { getCurrentLocation } from '../../services/locationService';
import { colors, elevation, gradients } from '../../theme/colors';
import { typography } from '../../theme/typography';

export type SegmentFilter = 'ALL' | 'INSTANT' | 'DAILY' | 'CARE';

type Props = {
  user: User;
  customer: CustomerRecord | null;
  categories: ServiceCategory[];
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  selectedCategoryId: string | null;
  selectedMap: Record<string, SelectedServiceItem>;
  onRefresh: () => void;
  onSelectCategory: (category: ServiceCategory, openSheet: boolean) => void;
  onClearSelections: () => void;
  onProceed: () => void;
  onCustomerUpdated: (updated: CustomerRecord) => void;
};

const ICON_BG_TINTS = [
  'rgba(79, 70, 229, 0.10)',
  'rgba(0, 196, 159, 0.12)',
  'rgba(245, 158, 11, 0.12)',
];

function getCategoryMinPriceLabel(category: ServiceCategory): string {
  const subs = Array.isArray(category.subCategories)
    ? category.subCategories
    : [];
  const subPrices = subs
    .map(s => Number(s.price))
    .filter(p => Number.isFinite(p) && p > 0);
  if (subPrices.length > 0) {
    const min = Math.min(...subPrices);
    return `From ₹${min.toLocaleString('en-IN')}`;
  }
  if (typeof category.price === 'number' && category.price > 0) {
    return `From ₹${category.price.toLocaleString('en-IN')}`;
  }
  if (category.basePrice && category.basePrice.trim()) {
    return category.basePrice.trim();
  }
  return 'Check rates';
}

function matchesSegment(
  category: ServiceCategory,
  segment: SegmentFilter,
): boolean {
  if (segment === 'ALL') {
    return true;
  }
  const nameLower = (category.name || '').toLowerCase();
  const codeLower = (category.code || '').toLowerCase();
  const slaLower = (category.sla || '').toLowerCase();
  const modeUpper = (category.mode || '').toUpperCase();

  const isCare =
    nameLower.includes('care') ||
    nameLower.includes('companion') ||
    codeLower.includes('care') ||
    slaLower.includes('retainer');

  if (segment === 'CARE') {
    return isCare;
  }
  if (segment === 'INSTANT') {
    return modeUpper === 'INSTANT';
  }
  if (segment === 'DAILY') {
    return modeUpper === 'SCHEDULED' && !isCare;
  }
  return true;
}

/**
 * Main Services Home tab shown after successful login.
 * Renders all parent categories fetched from MongoDB and opens the
 * SubServiceSheet popup when a category card is tapped.
 */
export function HomeServicesTab({
  user,
  customer,
  categories,
  loading,
  refreshing,
  error,
  selectedCategoryId,
  selectedMap,
  onRefresh,
  onSelectCategory,
  onClearSelections,
  onProceed,
  onCustomerUpdated,
}: Props) {
  const [segment, setSegment] = useState<SegmentFilter>('ALL');
  const [addressModalVisible, setAddressModalVisible] = useState(false);
  const [addFormVisible, setAddFormVisible] = useState(false);
  const [addressInput, setAddressInput] = useState('');
  const [savingAddress, setSavingAddress] = useState(false);
  const [detectingGps, setDetectingGps] = useState(false);
  const [detectedCoords, setDetectedCoords] = useState<{
    lat: number;
    long: number;
  } | null>(null);
  const [addressError, setAddressError] = useState<string | null>(null);

  const filteredCategories = useMemo(
    () => categories.filter(cat => matchesSegment(cat, segment)),
    [categories, segment],
  );

  const activeCategory = useMemo(() => {
    if (filteredCategories.length === 0) {
      return null;
    }
    return (
      filteredCategories.find(c => c._id === selectedCategoryId) ||
      filteredCategories[0]
    );
  }, [filteredCategories, selectedCategoryId]);

  const rows = useMemo(() => {
    const chunked: Array<Array<ServiceCategory | null>> = [];
    for (let i = 0; i < filteredCategories.length; i += 3) {
      const slice: Array<ServiceCategory | null> = filteredCategories.slice(
        i,
        i + 3,
      );
      while (slice.length < 3) {
        slice.push(null);
      }
      chunked.push(slice);
    }
    return chunked;
  }, [filteredCategories]);

  const selectedItems = useMemo(
    () => Object.values(selectedMap),
    [selectedMap],
  );
  const selectedTotalPrice = useMemo(
    () =>
      selectedItems.reduce(
        (sum, item) => sum + (Number(item.subCategory.price) || 0),
        0,
      ),
    [selectedItems],
  );

  const currentAddress = useMemo(() => {
    const primary = customer?.location?.address?.trim();
    if (primary) {
      return primary;
    }
    const defaultSaved = customer?.savedAddresses?.find(a => a.isDefault);
    if (defaultSaved?.address?.trim()) {
      return defaultSaved.address.trim();
    }
    const firstSaved = customer?.savedAddresses?.[0]?.address?.trim();
    if (firstSaved) {
      return firstSaved;
    }
    return 'Tap to set your society address';
  }, [customer]);

  const openAddressModal = () => {
    setAddressInput(
      customer?.location?.address?.trim() || '',
    );
    setDetectedCoords(null);
    setAddressError(null);
    setAddressModalVisible(true);
  };

  const handleDetectAddressGps = async () => {
    setAddressError(null);
    setDetectingGps(true);
    try {
      const coords = await getCurrentLocation();
      setDetectedCoords({
        lat: Number(coords.latitude.toFixed(6)),
        long: Number(coords.longitude.toFixed(6)),
      });
      const geo = await reverseGeocode(coords.latitude, coords.longitude);
      const resolved = formatGeocodeAddress(geo);
      if (resolved) {
        setAddressInput(resolved);
      } else {
        setAddressError('Coordinates captured. Could not resolve address from GPS — please type it.');
      }
    } catch (err) {
      setAddressError(
        (err as { message?: string } | null)?.message ||
        'Location unavailable.',
      );
    } finally {
      setDetectingGps(false);
    }
  };

  const handleSaveAddress = async (
    overrideSaved?: {
      address: string;
      contactName?: string;
      contactPhone?: string;
      lat?: number | null;
      long?: number | null;
      label?: string;
    },
  ) => {
    const nextAddress = (overrideSaved?.address ?? addressInput).trim();
    if (!nextAddress) {
      setAddressError('Please enter your society or apartment address.');
      return;
    }
    if (!customer) {
      setAddressModalVisible(false);
      setAddFormVisible(false);
      return;
    }

    const nextLat =
      typeof overrideSaved?.lat === 'number'
        ? overrideSaved.lat
        : detectedCoords?.lat ?? customer.location?.lat;
    const nextLong =
      typeof overrideSaved?.long === 'number'
        ? overrideSaved.long
        : detectedCoords?.long ?? customer.location?.long;
    const nextContactName =
      overrideSaved?.contactName ?? customer.location?.contactName;
    const nextContactPhone =
      overrideSaved?.contactPhone ?? customer.location?.contactPhone;

    setAddressError(null);
    setSavingAddress(true);
    try {
      const result = await updateCustomerData(
        user,
        {
          name: customer.name || user.displayName || 'Resident',
          email: customer.email || user.email || '',
          mobileNumber: customer.mobileNumber || user.phoneNumber || '',
          alternateMobile:
            customer.alternateMobile ?? customer.alternateMobileNumber,
          gender:
            customer.gender === 'Female' || customer.gender === 'Other'
              ? customer.gender
              : 'Male',
          dateOfBirth: customer.dateOfBirth || '1995-01-01',
          location: {
            address: nextAddress,
            contactName: nextContactName,
            contactPhone: nextContactPhone,
            lat: nextLat,
            long: nextLong,
          },
        },
        customer,
      );
      if (result.data) {
        onCustomerUpdated(result.data);
      } else {
        onCustomerUpdated({
          ...customer,
          location: {
            ...customer.location,
            address: nextAddress,
            contactName: nextContactName,
            contactPhone: nextContactPhone,
            lat: nextLat,
            long: nextLong,
          },
        });
      }
      setAddressModalVisible(false);
      setAddFormVisible(false);
    } catch (err) {
      setAddressError(
        (err as { message?: string } | null)?.message ||
        'Failed to update address.',
      );
    } finally {
      setSavingAddress(false);
    }
  };

  const handleSaveNewHomeAddress = async (
    formPayload: AddressFormSubmitPayload,
  ) => {
    if (!customer) {
      setAddFormVisible(false);
      return;
    }
    const existing = Array.isArray(customer.savedAddresses)
      ? customer.savedAddresses
      : [];
    const updatedList = [
      ...existing.map(a => ({ ...a, isDefault: false })),
      {
        _id: `addr-${Date.now()}`,
        label: formPayload.label,
        contactName: formPayload.contactName,
        contactPhone: formPayload.contactPhone,
        address: formPayload.address,
        lat: formPayload.lat ?? null,
        long: formPayload.long ?? null,
        isDefault: true,
      },
    ];

    setAddressError(null);
    setSavingAddress(true);
    try {
      const result = await updateCustomerData(
        user,
        {
          name: customer.name || user.displayName || 'Resident',
          email: customer.email || user.email || '',
          mobileNumber: customer.mobileNumber || user.phoneNumber || '',
          alternateMobile:
            customer.alternateMobile ?? customer.alternateMobileNumber,
          gender:
            customer.gender === 'Female' || customer.gender === 'Other'
              ? customer.gender
              : 'Male',
          dateOfBirth: customer.dateOfBirth || '1995-01-01',
          location: {
            address: formPayload.address,
            contactName: formPayload.contactName,
            contactPhone: formPayload.contactPhone,
            lat: formPayload.lat,
            long: formPayload.long,
          },
          savedAddresses: updatedList,
        },
        customer,
      );
      if (result.data) {
        onCustomerUpdated({
          ...result.data,
          savedAddresses:
            Array.isArray(result.data.savedAddresses) &&
            result.data.savedAddresses.length > 0
              ? result.data.savedAddresses
              : updatedList,
        });
      } else {
        onCustomerUpdated({
          ...customer,
          location: {
            ...customer.location,
            address: formPayload.address,
            contactName: formPayload.contactName,
            contactPhone: formPayload.contactPhone,
            lat: formPayload.lat,
            long: formPayload.long,
          },
          savedAddresses: updatedList,
        });
      }
      setAddFormVisible(false);
      setAddressModalVisible(false);
    } catch (err) {
      setAddressError(
        (err as { message?: string } | null)?.message ||
          'Failed to save address.',
      );
    } finally {
      setSavingAddress(false);
    }
  };

  return (
    <View style={styles.container}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          selectedItems.length > 0 && styles.scrollContentWithFloatingBar,
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[colors.primary]}
            tintColor={colors.primary}
          />
        }>
        {/* Society Location Switcher */}
        <View style={styles.sectionPad}>
          <TouchableOpacity
            testID="location-switcher-card"
            style={styles.locationCard}
            onPress={openAddressModal}
            activeOpacity={0.85}>
            <View style={styles.locationLeft}>
              <View style={styles.locationIconBox}>
                <LocationPinIcon color={colors.secondaryDark} size={22} />
              </View>
              <View style={styles.locationTextCol}>
                <View style={styles.locationAddressRow}>
                  <Text style={styles.locationAddress} numberOfLines={1}>
                    {currentAddress}
                  </Text>
                  <ChevronDownIcon color={colors.onSurfaceVariant} size={16} />
                </View>
                <View style={styles.locationStatusRow}>
                  <View style={styles.pulseDot} />
                  <Text style={styles.dispatchActiveText}>
                    Instant Dispatch Active
                  </Text>
                  <Text style={styles.dotSep}>•</Text>
                  <Text style={styles.arrivalText}>Avg. 6 min arrival</Text>
                </View>
              </View>
            </View>

            <View style={styles.swapButton}>
              <SwapIcon color={colors.onSurfaceVariant} size={16} />
            </View>
          </TouchableOpacity>
        </View>

        {/* Quick Segment Tabs (All, Instant, Daily, Care) */}
        <View style={styles.sectionPad}>
          <View style={styles.segmentBar}>
            {(
              [
                { key: 'ALL', label: 'All' },
                { key: 'INSTANT', label: 'Instant', badge: '6m' },
                { key: 'DAILY', label: 'Daily' },
                { key: 'CARE', label: 'Care' },
              ] as Array<{ key: SegmentFilter; label: string; badge?: string }>
            ).map(tab => {
              const isActive = segment === tab.key;
              return (
                <TouchableOpacity
                  key={tab.key}
                  testID={`segment-tab-${tab.key.toLowerCase()}`}
                  style={[
                    styles.segmentPill,
                    isActive && styles.segmentPillActive,
                  ]}
                  onPress={() => setSegment(tab.key)}
                  activeOpacity={0.85}>
                  {isActive ? <View style={styles.segmentActiveDot} /> : null}
                  <Text
                    style={[
                      styles.segmentLabel,
                      isActive
                        ? styles.segmentLabelActive
                        : styles.segmentLabelInactive,
                    ]}>
                    {tab.label}
                  </Text>
                  {tab.badge ? (
                    <View
                      style={[
                        styles.segmentBadge,
                        isActive && styles.segmentBadgeActive,
                      ]}>
                      <Text
                        style={[
                          styles.segmentBadgeText,
                          isActive && styles.segmentBadgeTextActive,
                        ]}>
                        {tab.badge}
                      </Text>
                    </View>
                  ) : null}
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Kweecko Society Guarantee Badge */}
        <View style={styles.sectionPad}>
          <View style={styles.guaranteeCard}>
            <View style={styles.guaranteeIconBox}>
              <ShieldCheckIcon color={colors.primary} size={15} />
            </View>
            <Text style={styles.guaranteeText} numberOfLines={2}>
              <Text style={styles.guaranteeLead}>Kweecko: </Text>
              100% Verified Agents &amp; Police-cleared pass
            </Text>
          </View>
        </View>

        {/* Parent Services Section */}
        <View style={[styles.sectionPad, styles.servicesSection]}>
          <View style={styles.sectionHeader}>
            <View style={styles.sectionTitleGroup}>
              <Text style={styles.sectionTitle}>Select Service</Text>
              <View style={styles.sosBadge}>
                <Text style={styles.sosBadgeText}>
                  {categories.length > 0
                    ? `${filteredCategories.length} Live`
                    : 'Instant SOS'}
                </Text>
              </View>
            </View>
            {/* <Text style={styles.sectionHint}>Tap to configure</Text> */}
          </View>

          {loading ? (
            <View style={styles.stateCard} testID="services-loading">
              <ActivityIndicator color={colors.primary} size="large" />
              <Text style={styles.stateTitle}>Loading services..</Text>
              <Text style={styles.stateSubtitle}>
                Fetching available categories and pricing
              </Text>
            </View>
          ) : error ? (
            <View style={styles.stateCard} testID="services-error">
              <Text style={styles.errorStateTitle}>
                Could not load services
              </Text>
              <Text style={styles.stateSubtitle}>{error}</Text>
              <TouchableOpacity
                style={styles.retryButton}
                onPress={onRefresh}
                activeOpacity={0.85}>
                <Text style={styles.retryButtonText}>Retry</Text>
              </TouchableOpacity>
            </View>
          ) : filteredCategories.length === 0 ? (
            <View style={styles.stateCard} testID="services-empty">
              <Text style={styles.stateTitle}>
                No services found in this segment
              </Text>
              <Text style={styles.stateSubtitle}>
                Switch back to All to view every service available.
              </Text>
            </View>
          ) : (
            <>
              {/* 3-Column Parent Services Grid */}
              <View style={styles.grid}>
                {rows.map((row, rowIndex) => (
                  <View key={`row-${rowIndex}`} style={styles.gridRow}>
                    {row.map((cat, colIndex) => {
                      if (!cat) {
                        return (
                          <View
                            key={`spacer-${rowIndex}-${colIndex}`}
                            style={styles.gridSpacer}
                          />
                        );
                      }

                      const isSelected = activeCategory?._id === cat._id;
                      const isPaused =
                        cat.isActive === false ||
                        cat.status?.toLowerCase() === 'paused';
                      const isSurge = cat.surge === 'HIGH';
                      const tintBg =
                        ICON_BG_TINTS[(rowIndex * 3 + colIndex) % ICON_BG_TINTS.length];

                      return (
                        <TouchableOpacity
                          key={cat._id}
                          testID={`parent-service-${cat.code || cat._id}`}
                          style={[
                            styles.serviceCard,
                            isSurge
                              ? styles.serviceCardSurge
                              : styles.serviceCardDefault,
                          ]}
                          onPress={() => onSelectCategory(cat, true)}
                          activeOpacity={0.85}>
                          {isPaused ? (
                            <View style={styles.pausedCornerPill}>
                              <Text style={styles.pausedCornerText}>
                                Paused
                              </Text>
                            </View>
                          ) : isSurge ? (
                            <View style={styles.surgeCornerPill}>
                              <Text style={styles.surgeCornerText}>SURGE</Text>
                            </View>
                          ) : null}

                          <View
                            style={[
                              styles.serviceIconBox,
                              { backgroundColor: tintBg },
                            ]}>
                            <Text style={styles.serviceIconEmoji}>
                              {cat.icon || '🛠️'}
                            </Text>
                          </View>

                          <Text style={styles.serviceName} numberOfLines={1}>
                            {cat.name}
                          </Text>

                          <Text
                            style={[
                              styles.servicePrice,
                              isSelected && styles.servicePriceSelected,
                            ]}
                            numberOfLines={1}>
                            {getCategoryMinPriceLabel(cat)}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                ))}
              </View>
            </>
          )}
        </View>
      </ScrollView>

      {/* Floating Action Summary Bar */}
      {selectedItems.length > 0 ? (
        <View
          testID="floating-summary-bar"
          style={styles.floatingBarWrap}
          pointerEvents="box-none">
          <View style={styles.floatingBar}>
            <View style={styles.floatingLeft}>
              <View style={styles.floatingCountBadge}>
                <Text style={styles.floatingCountText}>
                  {selectedItems.length}
                </Text>
              </View>
              <View style={styles.floatingTextCol}>
                <Text style={styles.floatingTitle} numberOfLines={1}>
                  {selectedItems.length === 1
                    ? selectedItems[0].subCategory.name
                    : `${selectedItems[0].subCategory.name} +${selectedItems.length - 1} more`}
                </Text>
                <Text style={styles.floatingSubtitle} numberOfLines={1}>
                  ₹{selectedTotalPrice.toLocaleString('en-IN')} • Instant
                  dispatch
                </Text>
              </View>
            </View>

            <View style={styles.floatingActions}>
              <TouchableOpacity
                testID="floating-clear-btn"
                style={styles.floatingClearBtn}
                onPress={onClearSelections}
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityLabel="Clear all selected services">
                <Text style={styles.floatingClearText}>Clear</Text>
              </TouchableOpacity>

              <TouchableOpacity
                testID="floating-proceed-btn"
                style={styles.floatingProceedBtn}
                onPress={onProceed}
                activeOpacity={0.9}>
                <Text style={styles.floatingProceedText}>Proceed</Text>
                <ArrowForwardIcon color={colors.white} size={15} />
              </TouchableOpacity>
            </View>
          </View>
        </View>
      ) : null}

      {/* Society Address Switcher Modal */}
      <Modal
        visible={addressModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setAddressModalVisible(false)}>
        <View style={styles.modalRoot}>
          <Pressable
            style={styles.modalBackdrop}
            onPress={() => setAddressModalVisible(false)}
          />
          <View style={styles.addressSheet}>
            <View style={styles.addressHeader}>
              <Text style={styles.addressTitle}>Society / Flat Address</Text>
              <TouchableOpacity
                style={styles.addressCloseBtn}
                onPress={() => setAddressModalVisible(false)}>
                <CloseIcon color={colors.onSurface} size={18} />
              </TouchableOpacity>
            </View>

            {customer?.savedAddresses && customer.savedAddresses.length > 0 ? (
              <View style={styles.savedList}>
                <Text style={styles.savedLabel}>Saved Addresses</Text>
                {customer.savedAddresses.map((saved, idx) => (
                  <TouchableOpacity
                    key={saved._id || `saved-${idx}`}
                    style={styles.savedItem}
                    onPress={() =>
                      saved.address
                        ? handleSaveAddress({
                            address: saved.address,
                            contactName: saved.contactName || saved.name,
                            contactPhone: saved.contactPhone || saved.phone,
                            lat: saved.lat,
                            long: saved.long,
                          })
                        : null
                    }
                    disabled={savingAddress}>
                    <Text style={styles.savedItemTitle}>
                      {saved.label || 'Saved'}
                    </Text>
                    <Text style={styles.savedItemAddress} numberOfLines={2}>
                      {saved.address}
                    </Text>
                    {saved.contactName || saved.name || saved.contactPhone || saved.phone ? (
                      <Text style={styles.savedItemAddress} numberOfLines={1}>
                        Attending:{' '}
                        {[
                          saved.contactName || saved.name,
                          saved.contactPhone || saved.phone,
                        ]
                          .filter(Boolean)
                          .join(' • ')}
                      </Text>
                    ) : null}
                  </TouchableOpacity>
                ))}
              </View>
            ) : null}

            <Text style={styles.inputLabel}>Update Current Address</Text>
            <TextInput
              style={styles.addressInput}
              placeholder="e.g. Palm Heights, Tower B - 804, HSR Layout"
              placeholderTextColor={colors.outline}
              value={addressInput}
              onChangeText={setAddressInput}
              multiline
            />

            {addressError ? (
              <Text style={styles.addressErrorText}>{addressError}</Text>
            ) : null}

            <View style={styles.addressActions}>
              <TouchableOpacity
                style={styles.gpsBtn}
                onPress={handleDetectAddressGps}
                disabled={detectingGps || savingAddress}>
                {detectingGps ? (
                  <ActivityIndicator color={colors.primary} size="small" />
                ) : (
                  <Text style={styles.gpsBtnText}>Use Current GPS</Text>
                )}
              </TouchableOpacity>

              {(customer?.savedAddresses?.length ?? 0) < MAX_SAVED_ADDRESSES ? (
                <TouchableOpacity
                  testID="home-open-add-address-form-btn"
                  style={styles.gpsBtn}
                  onPress={() => {
                    setAddressModalVisible(false);
                    setAddFormVisible(true);
                  }}
                  disabled={savingAddress}>
                  <Text style={styles.gpsBtnText}>Pin on Map &amp; Contact</Text>
                </TouchableOpacity>
              ) : null}

              <TouchableOpacity
                style={styles.saveAddrBtn}
                onPress={() => handleSaveAddress()}
                disabled={savingAddress}>
                {savingAddress ? (
                  <ActivityIndicator color={colors.white} size="small" />
                ) : (
                  <Text style={styles.saveAddrBtnText}>Save Address</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <AddressFormModal
        visible={addFormVisible}
        defaultContactName={customer?.name || user.displayName || ''}
        defaultContactPhone={customer?.mobileNumber || user.phoneNumber || ''}
        initialLat={null}
        initialLong={null}
        saving={savingAddress}
        externalError={addressError}
        onClose={() => setAddFormVisible(false)}
        onSave={handleSaveNewHomeAddress}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingTop: 12,
    paddingBottom: 28,
    gap: 12,
  },
  scrollContentWithFloatingBar: {
    paddingBottom: 96,
  },
  sectionPad: {
    paddingHorizontal: 16,
  },
  // Location Switcher
  locationCard: {
    backgroundColor: colors.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: 'rgba(226, 231, 255, 0.9)',
    borderRadius: 16,
    padding: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    ...elevation.shadowSm,
  },
  locationLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minWidth: 0,
  },
  locationIconBox: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(0, 196, 159, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  locationTextCol: {
    flex: 1,
    minWidth: 0,
  },
  locationAddressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  locationAddress: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightSemibold,
    fontSize: 15,
    color: colors.onSurface,
    flexShrink: 1,
  },
  locationStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 3,
  },
  pulseDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.secondary,
  },
  dispatchActiveText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightSemibold,
    fontSize: 11,
    color: colors.secondaryDark,
  },
  dotSep: {
    fontSize: 10,
    color: colors.outlineVariant,
  },
  arrivalText: {
    fontFamily: typography.fontFamily,
    fontSize: 11,
    color: colors.onSurfaceVariant,
  },
  swapButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.surfaceContainerLow,
    borderWidth: 1,
    borderColor: 'rgba(226, 231, 255, 0.7)',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  // Segment Tabs
  segmentBar: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 4,
    backgroundColor: colors.surfaceContainer,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(226, 231, 255, 0.8)',
  },
  segmentPill: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  segmentPillActive: {
    backgroundColor: gradients.buttonBackground,
    backgroundImage: gradients.primaryCss,
    ...elevation.shadowSm,
  },
  segmentActiveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.white,
  },
  segmentLabel: {
    fontFamily: typography.fontFamily,
    fontSize: 12,
  },
  segmentLabelActive: {
    fontWeight: typography.weightSemibold,
    color: colors.white,
  },
  segmentLabelInactive: {
    fontWeight: '500',
    color: colors.onSurfaceVariant,
  },
  segmentBadge: {
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 999,
    backgroundColor: 'rgba(79, 70, 229, 0.12)',
  },
  segmentBadgeActive: {
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
  },
  segmentBadgeText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 9.5,
    color: colors.primary,
  },
  segmentBadgeTextActive: {
    color: colors.white,
  },
  // Guarantee Badge
  guaranteeCard: {
    backgroundColor: colors.surfaceContainerLow,
    borderWidth: 1,
    borderColor: colors.surfaceContainerHigh,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 9,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  guaranteeIconBox: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(79, 70, 229, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  guaranteeText: {
    flex: 1,
    fontFamily: typography.fontFamily,
    fontSize: 11.5,
    color: colors.onSurfaceVariant,
  },
  guaranteeLead: {
    fontWeight: typography.weightSemibold,
    color: colors.primary,
  },
  // Services Section
  servicesSection: {
    paddingTop: 2,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  sectionTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sectionTitle: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 16,
    color: colors.onSurface,
    letterSpacing: -0.2,
  },
  sosBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: 'rgba(0, 196, 159, 0.15)',
  },
  sosBadgeText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 10,
    color: colors.secondaryDark,
  },
  sectionHint: {
    fontFamily: typography.fontFamily,
    fontSize: 12,
    fontWeight: '500',
    color: colors.onSurfaceVariant,
  },
  // States
  stateCard: {
    backgroundColor: colors.surfaceContainerLowest,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.surfaceContainerHigh,
    padding: 24,
    alignItems: 'center',
    gap: 8,
  },
  stateTitle: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 14,
    color: colors.onSurface,
    marginTop: 4,
  },
  errorStateTitle: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 15,
    color: colors.error,
  },
  stateSubtitle: {
    fontFamily: typography.fontFamily,
    fontSize: 12.5,
    color: colors.onSurfaceVariant,
    textAlign: 'center',
    lineHeight: 18,
  },
  retryButton: {
    marginTop: 6,
    paddingHorizontal: 20,
    paddingVertical: 9,
    borderRadius: 999,
    backgroundColor: gradients.buttonBackground,
    backgroundImage: gradients.primaryCss,
  },
  retryButtonText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 12.5,
    color: colors.white,
  },
  // 3-Column Grid
  grid: {
    gap: 8,
  },
  gridRow: {
    flexDirection: 'row',
    gap: 8,
  },
  gridSpacer: {
    flex: 1,
  },
  serviceCard: {
    flex: 1,
    backgroundColor: colors.surfaceContainerLowest,
    borderRadius: 14,
    padding: 10,
    alignItems: 'center',
    position: 'relative',
    ...elevation.shadowSm,
  },
  serviceCardSelected: {
    borderWidth: 2,
    borderColor: colors.primary,
  },
  serviceCardDefault: {
    borderWidth: 1,
    borderColor: 'rgba(226, 231, 255, 0.9)',
  },
  serviceCardSurge: {
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.45)',
  },
  selectedCheckCorner: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pausedCornerPill: {
    position: 'absolute',
    top: 5,
    right: 5,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 999,
    backgroundColor: 'rgba(245, 158, 11, 0.16)',
  },
  pausedCornerText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 8,
    color: '#B45309',
  },
  surgeCornerPill: {
    position: 'absolute',
    top: 5,
    right: 5,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 999,
    backgroundColor: 'rgba(245, 158, 11, 0.16)',
  },
  surgeCornerText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 8,
    color: '#B45309',
  },
  serviceIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
    marginBottom: 6,
  },
  serviceIconEmoji: {
    fontSize: 20,
  },
  serviceName: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 12,
    color: colors.onSurface,
    textAlign: 'center',
    width: '100%',
  },
  servicePrice: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightSemibold,
    fontSize: 10,
    color: colors.onSurfaceVariant,
    marginTop: 2,
    textAlign: 'center',
  },
  servicePriceSelected: {
    fontWeight: typography.weightBold,
    color: colors.primary,
  },
  // Floating Action Bar
  floatingBarWrap: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 12,
    zIndex: 40,
  },
  floatingBar: {
    backgroundColor: colors.onSurface,
    borderRadius: 16,
    padding: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    ...elevation.shadowLg,
  },
  floatingLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingLeft: 4,
    minWidth: 0,
  },
  floatingCountBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.secondary,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  floatingCountText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 12,
    color: colors.onSurface,
  },
  floatingTextCol: {
    flex: 1,
    minWidth: 0,
  },
  floatingTitle: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightSemibold,
    fontSize: 12.5,
    color: colors.white,
  },
  floatingSubtitle: {
    fontFamily: typography.fontFamily,
    fontSize: 10.5,
    color: colors.surfaceVariant,
    marginTop: 1,
  },
  floatingActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginLeft: 8,
    flexShrink: 0,
  },
  floatingClearBtn: {
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.22)',
    borderRadius: 12,
    paddingHorizontal: 11,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  floatingClearText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightSemibold,
    fontSize: 12,
    color: colors.white,
  },
  floatingProceedBtn: {
    backgroundColor: gradients.buttonBackground,
    backgroundImage: gradients.primaryCss,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  floatingProceedText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 12,
    color: colors.white,
  },
  // Address Modal
  modalRoot: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  modalBackdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
  },
  addressSheet: {
    backgroundColor: colors.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    gap: 12,
  },
  addressHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  addressTitle: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 17,
    color: colors.onSurface,
  },
  addressCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.surfaceContainer,
    alignItems: 'center',
    justifyContent: 'center',
  },
  savedList: {
    gap: 8,
  },
  savedLabel: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightSemibold,
    fontSize: 12,
    color: colors.onSurfaceVariant,
  },
  savedItem: {
    padding: 12,
    borderRadius: 12,
    backgroundColor: colors.surfaceContainerLow,
    borderWidth: 1,
    borderColor: colors.surfaceContainerHigh,
  },
  savedItemTitle: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 12.5,
    color: colors.primary,
  },
  savedItemAddress: {
    fontFamily: typography.fontFamily,
    fontSize: 12.5,
    color: colors.onSurface,
    marginTop: 2,
  },
  inputLabel: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightSemibold,
    fontSize: 12.5,
    color: colors.onSurface,
  },
  addressInput: {
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    borderRadius: 12,
    padding: 12,
    fontFamily: typography.fontFamily,
    fontSize: 13.5,
    color: colors.onSurface,
    minHeight: 70,
    textAlignVertical: 'top',
  },
  addressErrorText: {
    fontFamily: typography.fontFamily,
    fontSize: 12,
    color: colors.error,
  },
  addressActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  gpsBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gpsBtnText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 13,
    color: colors.primary,
  },
  saveAddrBtn: {
    flex: 1,
    backgroundColor: gradients.buttonBackground,
    backgroundImage: gradients.primaryCss,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveAddrBtnText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 13,
    color: colors.white,
  },
});
