import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  LayoutChangeEvent,
  Modal,
  PanResponder,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  formatGeocodeAddress,
  reverseGeocode,
} from '../services/consumerApi';
import { getCurrentLocation } from '../services/locationService';
import { colors, elevation, gradients } from '../theme/colors';
import { typography } from '../theme/typography';
import { CloseIcon, LocationPinIcon, NearMeIcon } from './Icons';

export type PinnedLocationResult = {
  lat: number;
  long: number;
  address: string;
};

type Props = {
  visible: boolean;
  initialLat?: number | null;
  initialLong?: number | null;
  onClose: () => void;
  onConfirmPin: (result: PinnedLocationResult) => void;
};

const MAP_HEIGHT = 270;
const DEFAULT_MAP_WIDTH = 320;
const TILE_SIZE = 256;
const MIN_ZOOM = 5;
const MAX_ZOOM = 16;
const DEFAULT_ZOOM = 14;
const DEFAULT_LAT = 28.6139;
const DEFAULT_LNG = 77.209;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function projectLatLngToWorld(
  lat: number,
  lng: number,
  zoom: number,
): { x: number; y: number } {
  const clampedLat = clamp(lat, -85.0511, 85.0511);
  const worldSize = TILE_SIZE * Math.pow(2, zoom);
  const x = ((lng + 180) / 360) * worldSize;
  const sinLat = Math.sin((clampedLat * Math.PI) / 180);
  const y =
    (0.5 - Math.log((1 + sinLat) / (1 - sinLat)) / (4 * Math.PI)) * worldSize;
  return { x, y };
}

export function unprojectWorldToLatLng(
  worldX: number,
  worldY: number,
  zoom: number,
): { lat: number; lng: number } {
  const worldSize = TILE_SIZE * Math.pow(2, zoom);
  const wrappedX = ((worldX % worldSize) + worldSize) % worldSize;
  const clampedY = clamp(worldY, 0, worldSize);
  const lng = (wrappedX / worldSize) * 360 - 180;
  const n = Math.PI - (2 * Math.PI * clampedY) / worldSize;
  const lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
  return {
    lat: Number(lat.toFixed(6)),
    lng: Number(lng.toFixed(6)),
  };
}

/**
 * Interactive drag-and-drop / pan-to-pin map modal.
 * Lets users pan across cities/areas, zoom from country (z=5) to street (z=16),
 * or drop the pin anywhere and fetches the live address via GET /api/location/geocode.
 */
export function MapPinPickerModal({
  visible,
  initialLat,
  initialLong,
  onClose,
  onConfirmPin,
}: Props) {
  const startLat =
    typeof initialLat === 'number' && Number.isFinite(initialLat) && initialLat !== 0
      ? initialLat
      : DEFAULT_LAT;
  const startLng =
    typeof initialLong === 'number' && Number.isFinite(initialLong) && initialLong !== 0
      ? initialLong
      : DEFAULT_LNG;

  const [mapWidth, setMapWidth] = useState(DEFAULT_MAP_WIDTH);
  const [zoom, setZoom] = useState(DEFAULT_ZOOM);
  const [center, setCenter] = useState({ lat: startLat, lng: startLng });
  const [resolvedAddress, setResolvedAddress] = useState('');
  const [geocoding, setGeocoding] = useState(false);
  const [locatingGps, setLocatingGps] = useState(false);
  const [geocodeError, setGeocodeError] = useState<string | null>(null);

  const centerRef = useRef(center);
  const zoomRef = useRef(zoom);
  const mapWidthRef = useRef(mapWidth);
  const dragOriginRef = useRef<{ worldX: number; worldY: number; zoom: number } | null>(
    null,
  );
  const latestLookupIdRef = useRef(0);

  centerRef.current = center;
  zoomRef.current = zoom;
  mapWidthRef.current = mapWidth;

  const fetchAddressForCoords = useCallback(async (lat: number, lng: number) => {
    const reqId = ++latestLookupIdRef.current;
    setGeocoding(true);
    setGeocodeError(null);
    try {
      const geo = await reverseGeocode(lat, lng);
      if (reqId !== latestLookupIdRef.current) {
        return;
      }
      const formatted = formatGeocodeAddress(geo);
      if (formatted) {
        setResolvedAddress(formatted);
      } else {
        setResolvedAddress('');
        setGeocodeError('Address lookup unavailable for this pin. You can still type it.');
      }
    } catch {
      if (reqId === latestLookupIdRef.current) {
        setGeocodeError('Unable to fetch address for these coordinates.');
      }
    } finally {
      if (reqId === latestLookupIdRef.current) {
        setGeocoding(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!visible) {
      return;
    }
    const hasValidInitial =
      typeof initialLat === 'number' &&
      Number.isFinite(initialLat) &&
      initialLat !== 0 &&
      typeof initialLong === 'number' &&
      Number.isFinite(initialLong) &&
      initialLong !== 0;

    if (hasValidInitial) {
      const nextLat = initialLat as number;
      const nextLng = initialLong as number;
      setCenter({ lat: nextLat, lng: nextLng });
      setZoom(15);
      setResolvedAddress('');
      fetchAddressForCoords(nextLat, nextLng);
      return;
    }

    let cancelled = false;
    setCenter({ lat: DEFAULT_LAT, lng: DEFAULT_LNG });
    setZoom(DEFAULT_ZOOM);
    setResolvedAddress('');
    setLocatingGps(true);
    setGeocodeError(null);

    getCurrentLocation()
      .then(coords => {
        if (cancelled) {
          return;
        }
        const live = {
          lat: Number(coords.latitude.toFixed(6)),
          lng: Number(coords.longitude.toFixed(6)),
        };
        setCenter(live);
        setZoom(16);
        fetchAddressForCoords(live.lat, live.lng);
      })
      .catch(() => {
        if (cancelled) {
          return;
        }
        fetchAddressForCoords(DEFAULT_LAT, DEFAULT_LNG);
      })
      .finally(() => {
        if (!cancelled) {
          setLocatingGps(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [visible, initialLat, initialLong, fetchAddressForCoords]);

  const handleLayout = (event: LayoutChangeEvent) => {
    const w = Math.round(event.nativeEvent.layout.width);
    if (w > 0 && Math.abs(w - mapWidth) > 2) {
      setMapWidth(w);
    }
  };

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: () => {
          const cur = centerRef.current;
          const z = zoomRef.current;
          const world = projectLatLngToWorld(cur.lat, cur.lng, z);
          dragOriginRef.current = { worldX: world.x, worldY: world.y, zoom: z };
        },
        onPanResponderMove: (_evt, gestureState) => {
          const origin = dragOriginRef.current;
          if (!origin) {
            return;
          }
          const next = unprojectWorldToLatLng(
            origin.worldX - gestureState.dx,
            origin.worldY - gestureState.dy,
            origin.zoom,
          );
          setCenter(next);
        },
        onPanResponderRelease: (evt, gestureState) => {
          const origin = dragOriginRef.current;
          dragOriginRef.current = null;
          if (!origin) {
            return;
          }
          let finalCoords: { lat: number; lng: number };
          if (
            Math.abs(gestureState.dx) < 5 &&
            Math.abs(gestureState.dy) < 5 &&
            typeof evt?.nativeEvent?.locationX === 'number' &&
            typeof evt?.nativeEvent?.locationY === 'number'
          ) {
            // Tap on map surface moves pin directly to tapped spot
            const offsetX = evt.nativeEvent.locationX - mapWidthRef.current / 2;
            const offsetY = evt.nativeEvent.locationY - MAP_HEIGHT / 2;
            finalCoords = unprojectWorldToLatLng(
              origin.worldX + offsetX,
              origin.worldY + offsetY,
              origin.zoom,
            );
          } else {
            finalCoords = unprojectWorldToLatLng(
              origin.worldX - gestureState.dx,
              origin.worldY - gestureState.dy,
              origin.zoom,
            );
          }
          setCenter(finalCoords);
          fetchAddressForCoords(finalCoords.lat, finalCoords.lng);
        },
      }),
    [fetchAddressForCoords],
  );

  const mapTiles = useMemo(() => {
    const centerWorld = projectLatLngToWorld(center.lat, center.lng, zoom);
    const topLeftWorldX = centerWorld.x - mapWidth / 2;
    const topLeftWorldY = centerWorld.y - MAP_HEIGHT / 2;
    const numTiles = Math.pow(2, zoom);
    const minTileX = Math.floor(topLeftWorldX / TILE_SIZE);
    const maxTileX = Math.floor((topLeftWorldX + mapWidth - 1) / TILE_SIZE);
    const minTileY = Math.floor(topLeftWorldY / TILE_SIZE);
    const maxTileY = Math.floor((topLeftWorldY + MAP_HEIGHT - 1) / TILE_SIZE);

    const tiles: Array<{ key: string; uri: string; left: number; top: number }> =
      [];
    for (let ty = minTileY; ty <= maxTileY; ty += 1) {
      if (ty < 0 || ty >= numTiles) {
        continue;
      }
      for (let tx = minTileX; tx <= maxTileX; tx += 1) {
        const wrappedX = ((tx % numTiles) + numTiles) % numTiles;
        tiles.push({
          key: `${zoom}-${wrappedX}-${ty}`,
          uri: `https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/${zoom}/${ty}/${wrappedX}`,
          left: tx * TILE_SIZE - topLeftWorldX,
          top: ty * TILE_SIZE - topLeftWorldY,
        });
      }
    }
    return tiles;
  }, [center.lat, center.lng, mapWidth, zoom]);

  const handleUseCurrentGps = async () => {
    setLocatingGps(true);
    setGeocodeError(null);
    try {
      const coords = await getCurrentLocation();
      const next = {
        lat: Number(coords.latitude.toFixed(6)),
        lng: Number(coords.longitude.toFixed(6)),
      };
      setCenter(next);
      setZoom(16);
      fetchAddressForCoords(next.lat, next.lng);
    } catch (err) {
      setGeocodeError(
        (err as { message?: string } | null)?.message ||
          'Current GPS location unavailable.',
      );
    } finally {
      setLocatingGps(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet} testID="map-pin-picker-modal">
          <View style={styles.headerRow}>
            <View style={styles.headerTextCol}>
              <Text style={styles.title}>Pin Address Location</Text>
              <Text style={styles.subtitle}>
                Drag map or tap anywhere to pin exact lat/lng
              </Text>
            </View>
            <TouchableOpacity
              testID="map-pin-close-btn"
              style={styles.closeBtn}
              onPress={onClose}>
              <CloseIcon color={colors.onSurface} size={16} />
            </TouchableOpacity>
          </View>

          {/* Interactive Drag/Pan Map Viewport */}
          <View
            style={styles.mapFrame}
            onLayout={handleLayout}
            testID="map-pin-canvas">
            <View style={styles.vectorFallback} pointerEvents="none">
              <View style={[styles.gridLineH, styles.gridH1]} />
              <View style={[styles.gridLineH, styles.gridH2]} />
              <View style={[styles.gridLineV, styles.gridV1]} />
              <View style={[styles.gridLineV, styles.gridV2]} />
            </View>

            <View style={styles.tilesLayer} pointerEvents="none">
              {mapTiles.map(tile => (
                <Image
                  key={tile.key}
                  source={{ uri: tile.uri }}
                  resizeMode="cover"
                  style={[
                    styles.tileImg,
                    { left: tile.left, top: tile.top },
                  ]}
                />
              ))}
            </View>

            {/* Draggable / tappable pan gesture layer */}
            <View
              testID="map-pin-drag-surface"
              style={styles.gestureLayer}
              {...panResponder.panHandlers}
            />

            {/* Fixed Center Target Pin */}
            <View style={styles.centerPinOverlay} pointerEvents="none">
              <View style={styles.centerPinHalo}>
                <View style={styles.centerPinCircle}>
                  <LocationPinIcon color={colors.white} size={16} />
                </View>
              </View>
              <View style={styles.centerPinShadowDot} />
            </View>

            {/* Zoom + Recenter GPS Controls */}
            <View style={styles.controlsCol} pointerEvents="box-none">
              <View style={styles.zoomBox}>
                <TouchableOpacity
                  testID="map-pin-zoom-in"
                  style={styles.controlBtn}
                  onPress={() => setZoom(prev => clamp(prev + 1, MIN_ZOOM, MAX_ZOOM))}>
                  <Text style={styles.zoomGlyph}>+</Text>
                </TouchableOpacity>
                <View style={styles.zoomSep} />
                <TouchableOpacity
                  testID="map-pin-zoom-out"
                  style={styles.controlBtn}
                  onPress={() => setZoom(prev => clamp(prev - 1, MIN_ZOOM, MAX_ZOOM))}>
                  <Text style={styles.zoomGlyph}>−</Text>
                </TouchableOpacity>
              </View>

              <TouchableOpacity
                testID="map-pin-gps-btn"
                style={styles.gpsCircleBtn}
                onPress={handleUseCurrentGps}
                disabled={locatingGps}>
                {locatingGps ? (
                  <ActivityIndicator color={colors.primary} size="small" />
                ) : (
                  <NearMeIcon color={colors.primary} size={15} />
                )}
              </TouchableOpacity>
            </View>
          </View>

          {/* Pinned Coordinates & Reverse Geocoded Address Preview */}
          <View style={styles.previewCard} testID="map-pin-preview-card">
            <View style={styles.coordsBadgeRow}>
              <Text style={styles.coordsOverline}>PINNED COORDINATES</Text>
              <Text style={styles.coordsValue} testID="map-pin-coords-text">
                {center.lat.toFixed(6)}, {center.lng.toFixed(6)}
              </Text>
            </View>

            {geocoding ? (
              <View style={styles.geocodingRow}>
                <ActivityIndicator color={colors.primary} size="small" />
                <Text style={styles.geocodingText}>
                  Fetching address for pinned area...
                </Text>
              </View>
            ) : (
              <Text style={styles.resolvedAddrText} numberOfLines={2}>
                {resolvedAddress ||
                  geocodeError ||
                  `Pinned at ${center.lat.toFixed(5)}, ${center.lng.toFixed(5)}`}
              </Text>
            )}
          </View>

          {/* Confirm CTA */}
          <TouchableOpacity
            testID="map-pin-confirm-btn"
            style={styles.confirmBtn}
            onPress={() =>
              onConfirmPin({
                lat: center.lat,
                long: center.lng,
                address: resolvedAddress,
              })
            }
            activeOpacity={0.9}>
            <Text style={styles.confirmBtnText}>Confirm Pinned Location</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(19, 27, 46, 0.55)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: colors.surfaceContainerLowest,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 16,
    paddingBottom: 24,
    gap: 12,
    ...elevation.shadowLg,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  headerTextCol: {
    flex: 1,
  },
  title: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 17,
    color: colors.onSurface,
  },
  subtitle: {
    fontFamily: typography.fontFamily,
    fontSize: 12,
    color: colors.onSurfaceVariant,
    marginTop: 1,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.surfaceContainerLow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mapFrame: {
    height: MAP_HEIGHT,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#EFF4FA',
    borderWidth: 1,
    borderColor: colors.surfaceContainerHigh,
    position: 'relative',
  },
  vectorFallback: {
    ...StyleSheet.absoluteFill,
  },
  gridLineH: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: 'rgba(199, 196, 216, 0.35)',
  },
  gridH1: { top: '33%' },
  gridH2: { top: '66%' },
  gridLineV: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 1,
    backgroundColor: 'rgba(199, 196, 216, 0.35)',
  },
  gridV1: { left: '33%' },
  gridV2: { left: '66%' },
  tilesLayer: {
    ...StyleSheet.absoluteFill,
  },
  tileImg: {
    position: 'absolute',
    width: TILE_SIZE,
    height: TILE_SIZE,
  },
  gestureLayer: {
    ...StyleSheet.absoluteFill,
    zIndex: 2,
  },
  centerPinOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 3,
  },
  centerPinHalo: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(79, 70, 229, 0.22)',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -12,
  },
  centerPinCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.primary,
    borderWidth: 2,
    borderColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    ...elevation.shadowMd,
  },
  centerPinShadowDot: {
    width: 8,
    height: 4,
    borderRadius: 4,
    backgroundColor: 'rgba(19, 27, 46, 0.32)',
    marginTop: 2,
  },
  controlsCol: {
    position: 'absolute',
    top: 10,
    right: 10,
    gap: 8,
    zIndex: 4,
    alignItems: 'center',
  },
  zoomBox: {
    backgroundColor: 'rgba(255, 255, 255, 0.96)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.surfaceContainer,
    overflow: 'hidden',
    ...elevation.shadowSm,
  },
  controlBtn: {
    width: 34,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  zoomGlyph: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 17,
    color: colors.onSurface,
    lineHeight: 19,
  },
  zoomSep: {
    height: 1,
    backgroundColor: colors.surfaceContainer,
  },
  gpsCircleBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255, 255, 255, 0.96)',
    borderWidth: 1,
    borderColor: colors.surfaceContainer,
    alignItems: 'center',
    justifyContent: 'center',
    ...elevation.shadowSm,
  },
  previewCard: {
    backgroundColor: colors.surfaceContainerLow,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.surfaceContainer,
    padding: 12,
    gap: 5,
  },
  coordsBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  coordsOverline: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 10,
    letterSpacing: 0.6,
    color: colors.primary,
  },
  coordsValue: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 11.5,
    color: colors.secondaryDark,
  },
  geocodingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  geocodingText: {
    fontFamily: typography.fontFamily,
    fontSize: 12.5,
    color: colors.onSurfaceVariant,
  },
  resolvedAddrText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightSemibold,
    fontSize: 13,
    lineHeight: 18,
    color: colors.onSurface,
  },
  confirmBtn: {
    height: 46,
    borderRadius: 999,
    backgroundColor: gradients.buttonBackground,
    backgroundImage: gradients.primaryCss,
    alignItems: 'center',
    justifyContent: 'center',
    ...elevation.shadowSm,
  },
  confirmBtnText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 14,
    color: colors.white,
  },
});
