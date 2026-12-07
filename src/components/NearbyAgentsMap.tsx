import React, { useMemo, useState } from 'react';
import {
  Image,
  LayoutChangeEvent,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { LocationPinIcon, NearMeIcon } from './Icons';
import type { AgentRecord, CustomerRecord } from '../services/consumerApi';
import { colors, elevation } from '../theme/colors';
import { typography } from '../theme/typography';

export type MapAgentPoint = {
  agent: AgentRecord;
  displayName: string;
  firstName: string;
  distanceKm: number | null;
  etaMins: number | null;
  estimatePrice: number;
  isVerified: boolean;
};

type Props = {
  customer: CustomerRecord | null;
  shortCustomerLabel: string;
  agents: MapAgentPoint[];
  selectedAgentId: string | null;
  onSelectMapAgent?: (agentId: string) => void;
  onRefresh: () => void;
  refreshing?: boolean;
};

type LatLng = {
  lat: number;
  lng: number;
};

type PlacedAgentPin = {
  item: MapAgentPoint;
  x: number;
  y: number;
  hasRealCoords: boolean;
};

const MAP_HEIGHT = 240;
const DEFAULT_MAP_WIDTH = 340;
const TILE_SIZE = 256;
const MIN_ZOOM = 10;
const MAX_ZOOM = 16;
const DEFAULT_ZOOM = 14;
const YOU_PIN_WIDTH = 144;
const AGENT_PIN_WIDTH = 118;

const SAFE_MARGIN_X = 62;
const SAFE_MARGIN_TOP = 54;
const SAFE_MARGIN_BOTTOM = 58;

const FALLBACK_RING_SLOTS = [
  { dx: -102, dy: -36 },
  { dx: 102, dy: -34 },
  { dx: -96, dy: 40 },
  { dx: 96, dy: 38 },
  { dx: -118, dy: 2 },
  { dx: 118, dy: 2 },
];

function parseFiniteCoord(value: unknown): number | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function toValidLatLng(rawLat: unknown, rawLng: unknown): LatLng | null {
  const lat = parseFiniteCoord(rawLat);
  const lng = parseFiniteCoord(rawLng);
  if (lat === null || lng === null) {
    return null;
  }
  if (lat === 0 && lng === 0) {
    return null;
  }
  if (lat < -85.0511 || lat > 85.0511 || lng < -180 || lng > 180) {
    return null;
  }
  return { lat, lng };
}

export function extractCustomerCoords(
  customer: CustomerRecord | null,
): LatLng | null {
  const direct = toValidLatLng(
    customer?.location?.lat ?? customer?.location?.latitude,
    customer?.location?.long ?? customer?.location?.longitude,
  );
  if (direct) {
    return direct;
  }
  const defaultSaved =
    customer?.savedAddresses?.find(a => a.isDefault) ??
    customer?.savedAddresses?.[0];
  if (defaultSaved) {
    return toValidLatLng(defaultSaved.lat, defaultSaved.long);
  }
  return null;
}

export function extractAgentCoords(agent: AgentRecord): LatLng | null {
  return (
    toValidLatLng(
      agent.livelocation?.lat ?? agent.livelocation?.latitude,
      agent.livelocation?.long ?? agent.livelocation?.longitude,
    ) ?? toValidLatLng(agent.location?.latitude, agent.location?.longitude)
  );
}

function latLngToWorldPixel(
  lat: number,
  lng: number,
  zoom: number,
): { x: number; y: number } {
  const clampedLat = Math.max(-85.0511, Math.min(85.0511, lat));
  const worldSize = TILE_SIZE * Math.pow(2, zoom);
  const x = ((lng + 180) / 360) * worldSize;
  const sinLat = Math.sin((clampedLat * Math.PI) / 180);
  const y =
    (0.5 - Math.log((1 + sinLat) / (1 - sinLat)) / (4 * Math.PI)) * worldSize;
  return { x, y };
}

function approxKmBetween(a: LatLng, b: LatLng): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(a.lat)) *
    Math.cos(toRad(b.lat)) *
    Math.sin(dLng / 2) *
    Math.sin(dLng / 2);
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

function clamp(val: number, min: number, max: number): number {
  if (max <= min) {
    return (min + max) / 2;
  }
  return Math.max(min, Math.min(max, val));
}

/**
 * Interactive nearby-agents neighborhood map for the Select Agent page.
 * Renders real Web-Mercator street map tiles when GPS coordinates are present,
 * layered over a crisp vector road/radar backdrop so the map never appears blank
 * offline or without coordinates. Separates overlapping pins cleanly.
 */
export function NearbyAgentsMap({
  customer,
  shortCustomerLabel,
  agents,
  selectedAgentId,
  onSelectMapAgent,
  onRefresh,
  refreshing = false,
}: Props) {
  const [mapWidth, setMapWidth] = useState(DEFAULT_MAP_WIDTH);
  const [zoomOffset, setZoomOffset] = useState(0);

  const handleLayout = (event: LayoutChangeEvent) => {
    const measured = Math.round(event.nativeEvent.layout.width);
    if (measured > 0 && Math.abs(measured - mapWidth) > 2) {
      setMapWidth(measured);
    }
  };

  const customerCoords = useMemo(
    () => extractCustomerCoords(customer),
    [customer],
  );

  // Pick up to 6 agents for map readability, always keeping the selected agent visible.
  const visibleAgents = useMemo(() => {
    const top = agents.slice(0, 6);
    if (
      selectedAgentId &&
      !top.some(entry => entry.agent._id === selectedAgentId)
    ) {
      const selected = agents.find(entry => entry.agent._id === selectedAgentId);
      if (selected) {
        return [...top.slice(0, 5), selected];
      }
    }
    return top;
  }, [agents, selectedAgentId]);

  const agentCoordEntries = useMemo(
    () =>
      visibleAgents.map(item => ({
        item,
        coords: extractAgentCoords(item.agent),
      })),
    [visibleAgents],
  );

  const viewport = useMemo(() => {
    const agentsWithCoords = agentCoordEntries
      .map(e => e.coords)
      .filter((c): c is LatLng => c !== null);

    const anchor = customerCoords ?? agentsWithCoords[0] ?? null;
    if (!anchor) {
      return {
        hasRealMap: false,
        center: null as LatLng | null,
        zoom: DEFAULT_ZOOM,
        topLeftWorldX: 0,
        topLeftWorldY: 0,
      };
    }

    // Focus auto-fit on nearby coordinates (within 60 km of customer when available)
    // so distant outlier test coordinates don't zoom the map out to country level.
    const nearbyAgentCoords = customerCoords
      ? agentsWithCoords.filter(c => approxKmBetween(customerCoords, c) <= 60)
      : agentsWithCoords;
    const fitPoints: LatLng[] = customerCoords
      ? [customerCoords, ...nearbyAgentCoords]
      : nearbyAgentCoords;

    let centerLat = anchor.lat;
    let centerLng = anchor.lng;
    if (fitPoints.length > 1) {
      const lats = fitPoints.map(p => p.lat);
      const lngs = fitPoints.map(p => p.lng);
      centerLat = (Math.min(...lats) + Math.max(...lats)) / 2;
      centerLng = (Math.min(...lngs) + Math.max(...lngs)) / 2;
    }

    let baseZoom = DEFAULT_ZOOM;
    if (fitPoints.length > 1) {
      const availW = Math.max(120, mapWidth - SAFE_MARGIN_X * 2);
      const availH = Math.max(
        80,
        MAP_HEIGHT - SAFE_MARGIN_TOP - SAFE_MARGIN_BOTTOM,
      );
      baseZoom = 11;
      for (let z = 15; z >= 11; z -= 1) {
        const projected = fitPoints.map(pt =>
          latLngToWorldPixel(pt.lat, pt.lng, z),
        );
        const xs = projected.map(p => p.x);
        const ys = projected.map(p => p.y);
        const spanX = Math.max(...xs) - Math.min(...xs);
        const spanY = Math.max(...ys) - Math.min(...ys);
        if (spanX <= availW && spanY <= availH) {
          baseZoom = z;
          break;
        }
      }
    }

    const zoom = clamp(baseZoom + zoomOffset, MIN_ZOOM, MAX_ZOOM);
    const centerWorld = latLngToWorldPixel(centerLat, centerLng, zoom);
    return {
      hasRealMap: true,
      center: { lat: centerLat, lng: centerLng },
      zoom,
      topLeftWorldX: centerWorld.x - mapWidth / 2,
      topLeftWorldY: centerWorld.y - MAP_HEIGHT / 2,
    };
  }, [agentCoordEntries, customerCoords, mapWidth, zoomOffset]);

  const mapTiles = useMemo(() => {
    if (!viewport.hasRealMap) {
      return [];
    }
    const { zoom, topLeftWorldX, topLeftWorldY } = viewport;
    const numTiles = Math.pow(2, zoom);
    const minTileX = Math.floor(topLeftWorldX / TILE_SIZE);
    const maxTileX = Math.floor((topLeftWorldX + mapWidth - 1) / TILE_SIZE);
    const minTileY = Math.floor(topLeftWorldY / TILE_SIZE);
    const maxTileY = Math.floor((topLeftWorldY + MAP_HEIGHT - 1) / TILE_SIZE);

    const tiles: Array<{
      key: string;
      uri: string;
      left: number;
      top: number;
    }> = [];

    for (let ty = minTileY; ty <= maxTileY; ty += 1) {
      if (ty < 0 || ty >= numTiles) {
        continue;
      }
      for (let tx = minTileX; tx <= maxTileX; tx += 1) {
        const wrappedX = ((tx % numTiles) + numTiles) % numTiles;
        tiles.push({
          key: `${zoom}-${wrappedX}-${ty}`,
          // Clean, light-gray street basemap with no POI clutter (hospitals, shops, etc.) and no API key required
          uri: `https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/${zoom}/${ty}/${wrappedX}`,
          left: tx * TILE_SIZE - topLeftWorldX,
          top: ty * TILE_SIZE - topLeftWorldY,
        });
      }
    }
    return tiles;
  }, [mapWidth, viewport]);

  const { youPoint, placedAgents } = useMemo(() => {
    const minX = SAFE_MARGIN_X;
    const maxX = Math.max(minX + 10, mapWidth - SAFE_MARGIN_X);
    const minY = SAFE_MARGIN_TOP;
    const maxY = Math.max(minY + 10, MAP_HEIGHT - SAFE_MARGIN_BOTTOM);

    let youX = mapWidth / 2;
    let youY = (minY + maxY) / 2;

    if (viewport.hasRealMap && customerCoords) {
      const p = latLngToWorldPixel(
        customerCoords.lat,
        customerCoords.lng,
        viewport.zoom,
      );
      youX = clamp(p.x - viewport.topLeftWorldX, minX, maxX);
      youY = clamp(p.y - viewport.topLeftWorldY, minY, maxY);
    }

    const pins: PlacedAgentPin[] = agentCoordEntries.map((entry, idx) => {
      if (viewport.hasRealMap && entry.coords) {
        const p = latLngToWorldPixel(
          entry.coords.lat,
          entry.coords.lng,
          viewport.zoom,
        );
        return {
          item: entry.item,
          x: clamp(p.x - viewport.topLeftWorldX, minX, maxX),
          y: clamp(p.y - viewport.topLeftWorldY, minY, maxY),
          hasRealCoords: true,
        };
      }
      const slot = FALLBACK_RING_SLOTS[idx % FALLBACK_RING_SLOTS.length];
      return {
        item: entry.item,
        x: clamp(youX + slot.dx, minX, maxX),
        y: clamp(youY + slot.dy, minY, maxY),
        hasRealCoords: false,
      };
    });

    // De-conflict overlapping markers while staying inside safe bounds
    for (let pass = 0; pass < 8; pass += 1) {
      for (let i = 0; i < pins.length; i += 1) {
        // Keep clear of the center You marker
        const dxYou = pins[i].x - youX;
        const dyYou = pins[i].y - youY;
        if (Math.abs(dxYou) < 72 && Math.abs(dyYou) < 40) {
          const angle =
            dxYou === 0 && dyYou === 0
              ? (i * Math.PI) / 3 + 0.5
              : Math.atan2(dyYou, dxYou);
          pins[i].x = clamp(youX + Math.cos(angle) * 76, minX, maxX);
          pins[i].y = clamp(youY + Math.sin(angle) * 44, minY, maxY);
        }

        // Keep clear of previously placed agent markers
        for (let j = i + 1; j < pins.length; j += 1) {
          const dx = pins[j].x - pins[i].x;
          const dy = pins[j].y - pins[i].y;
          if (Math.abs(dx) < 68 && Math.abs(dy) < 34) {
            const angle =
              dx === 0 && dy === 0 ? (j + 1) * 0.9 : Math.atan2(dy, dx);
            const pushX = Math.cos(angle) * 18;
            const pushY = Math.sin(angle) * 12;
            pins[i].x = clamp(pins[i].x - pushX, minX, maxX);
            pins[i].y = clamp(pins[i].y - pushY, minY, maxY);
            pins[j].x = clamp(pins[j].x + pushX, minX, maxX);
            pins[j].y = clamp(pins[j].y + pushY, minY, maxY);
          }
        }
      }
    }

    return {
      youPoint: { x: youX, y: youY },
      placedAgents: pins,
    };
  }, [agentCoordEntries, customerCoords, mapWidth, viewport]);

  const handleRefreshAndRecenter = () => {
    setZoomOffset(0);
    onRefresh();
  };

  return (
    <View
      style={styles.mapCard}
      testID="agent-radar-card"
      onLayout={handleLayout}>
      {/* Vector street-grid & concentric radar backdrop (always visible as base/fallback) */}
      <View style={styles.vectorBackdrop} pointerEvents="none">
        <View style={[styles.blockPatch, styles.blockPatchA]} />
        <View style={[styles.blockPatch, styles.blockPatchB]} />
        <View style={[styles.blockPatch, styles.blockPatchC]} />

        <View style={[styles.roadH, styles.roadH1]} />
        <View style={[styles.roadH, styles.roadH2]} />
        <View style={[styles.roadH, styles.roadH3]} />
        <View style={[styles.roadV, styles.roadV1]} />
        <View style={[styles.roadV, styles.roadV2]} />
        <View style={[styles.roadV, styles.roadV3]} />
        <View style={styles.roadDiag} />

        <View
          style={[
            styles.radarRingOuter,
            { left: youPoint.x - 95, top: youPoint.y - 95 },
          ]}
        />
        <View
          style={[
            styles.radarRingInner,
            { left: youPoint.x - 52, top: youPoint.y - 52 },
          ]}
        />
      </View>

      {/* Slippy Web Mercator light-gray basemap tiles (no API key, no noisy POI icons) */}
      {viewport.hasRealMap ? (
        <View
          style={styles.tilesLayer}
          pointerEvents="none"
          testID="agent-map-tiles-layer">
          {mapTiles.map(tile => (
            <Image
              key={tile.key}
              source={{ uri: tile.uri }}
              resizeMode="cover"
              style={[
                styles.mapTileImage,
                { left: tile.left, top: tile.top },
              ]}
            />
          ))}
          <View style={styles.tileTintOverlay} />
        </View>
      ) : null}

      {/* Markers Layer */}
      <View style={styles.markersLayer} pointerEvents="box-none">
        {/* Customer ("You") Marker */}
        <View
          testID="agent-map-you-pin"
          pointerEvents="none"
          style={[
            styles.youPinWrap,
            {
              left: youPoint.x - YOU_PIN_WIDTH / 2,
              top: youPoint.y - 16,
            },
          ]}>
          <View style={styles.youPulseHalo}>
            <View style={styles.youPinCircle}>
              <LocationPinIcon color={colors.white} size={14} />
            </View>
          </View>
          <View style={styles.youLabelPill}>
            <Text style={styles.youLabelText} numberOfLines={1}>
              {shortCustomerLabel}
            </Text>
          </View>
        </View>

        {/* Active & On-Duty Agent Pins */}
        {placedAgents.map(({ item, x, y }) => {
          const isSelected = selectedAgentId === item.agent._id;
          const badgeText =
            item.distanceKm !== null
              ? `${item.distanceKm.toFixed(1)} km`
              : item.agent.cluster || 'On Duty';

          return (
            <TouchableOpacity
              key={`map-pin-${item.agent._id}`}
              testID={`agent-map-pin-${item.agent.agentId || item.agent._id}`}
              activeOpacity={0.85}
              onPress={() => onSelectMapAgent?.(item.agent._id)}
              style={[
                styles.agentPinWrap,
                isSelected && styles.agentPinWrapSelected,
                {
                  left: x - AGENT_PIN_WIDTH / 2,
                  top: y - 7,
                },
              ]}>
              <View
                style={[
                  styles.agentPinHalo,
                  isSelected && styles.agentPinHaloSelected,
                ]}>
                <View
                  style={[
                    styles.agentPinDot,
                    isSelected && styles.agentPinDotSelected,
                  ]}
                />
              </View>
              <View
                style={[
                  styles.agentPinPill,
                  isSelected && styles.agentPinPillSelected,
                ]}>
                <Text
                  style={[
                    styles.agentPinName,
                    isSelected && styles.agentPinTextSelected,
                  ]}
                  numberOfLines={1}>
                  {item.firstName}
                </Text>
                <Text
                  style={[
                    styles.agentPinDist,
                    isSelected && styles.agentPinDistSelected,
                  ]}
                  numberOfLines={1}>
                  {badgeText}
                </Text>
              </View>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Top Overlay: Live Pro Count & Map Controls */}
      <View style={styles.mapTopRow} pointerEvents="box-none">
        <View style={styles.statusPill}>
          <View style={styles.liveDot} />
          <Text style={styles.statusText}>
            {agents.length}{' '}
            {agents.length === 1
              ? 'Active & On-Duty Pro'
              : 'Active & On-Duty Pros'}
          </Text>
        </View>

        <View style={styles.controlsCluster}>
          {viewport.hasRealMap ? (
            <View style={styles.zoomGroup}>
              <TouchableOpacity
                testID="agent-map-zoom-in"
                style={styles.zoomBtn}
                onPress={() =>
                  setZoomOffset(prev =>
                    clamp(prev + 1, MIN_ZOOM - 14, MAX_ZOOM - 10),
                  )
                }
                activeOpacity={0.8}
                accessibilityLabel="Zoom in map">
                <Text style={styles.zoomBtnText}>+</Text>
              </TouchableOpacity>
              <View style={styles.zoomDivider} />
              <TouchableOpacity
                testID="agent-map-zoom-out"
                style={styles.zoomBtn}
                onPress={() =>
                  setZoomOffset(prev =>
                    clamp(prev - 1, MIN_ZOOM - 14, MAX_ZOOM - 10),
                  )
                }
                activeOpacity={0.8}
                accessibilityLabel="Zoom out map">
                <Text style={styles.zoomBtnText}>−</Text>
              </TouchableOpacity>
            </View>
          ) : null}

          <TouchableOpacity
            testID="agent-radar-refresh-btn"
            style={styles.refreshBtn}
            onPress={handleRefreshAndRecenter}
            disabled={refreshing}
            activeOpacity={0.8}
            accessibilityLabel="Refresh and center nearby agents map">
            <NearMeIcon color={colors.primary} size={14} />
          </TouchableOpacity>
        </View>
      </View>

      {/* Bottom Overlay: Map Mode + Assurance Tags */}
      <View style={styles.mapBottomRow} pointerEvents="none">
        {/* <View style={styles.tagPill}>
          <Text style={styles.tagText}>Pre-cleared entry passes</Text>
        </View> */}
        {/* <View style={styles.tagPill}>
          <Text style={styles.tagText}>
            {hasAnyGpsCoords ? 'Live GPS Map' : 'Live Availability'}
          </Text>
        </View> */}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  mapCard: {
    height: MAP_HEIGHT,
    borderRadius: 18,
    overflow: 'hidden',
    backgroundColor: '#EEF2FF',
    borderWidth: 1,
    borderColor: colors.surfaceContainer,
    position: 'relative',
    ...elevation.shadowSm,
  },
  vectorBackdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#EFF4FA',
  },
  blockPatch: {
    position: 'absolute',
    borderRadius: 10,
    backgroundColor: '#E3ECF7',
  },
  blockPatchA: {
    top: '14%',
    left: '8%',
    width: '26%',
    height: '28%',
  },
  blockPatchB: {
    top: '18%',
    right: '10%',
    width: '22%',
    height: '32%',
    backgroundColor: '#DFEFEA',
  },
  blockPatchC: {
    bottom: '16%',
    left: '28%',
    width: '32%',
    height: '24%',
  },
  roadH: {
    position: 'absolute',
    left: -10,
    right: -10,
    height: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
  },
  roadH1: { top: '26%' },
  roadH2: { top: '56%', height: 8 },
  roadH3: { top: '82%' },
  roadV: {
    position: 'absolute',
    top: -10,
    bottom: -10,
    width: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
  },
  roadV1: { left: '22%' },
  roadV2: { left: '53%', width: 8 },
  roadV3: { left: '80%' },
  roadDiag: {
    position: 'absolute',
    top: '42%',
    left: '-10%',
    width: '120%',
    height: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.78)',
    transform: [{ rotate: '-11deg' }],
  },
  radarRingOuter: {
    position: 'absolute',
    width: 190,
    height: 190,
    borderRadius: 95,
    borderWidth: 1,
    borderColor: 'rgba(53, 37, 205, 0.14)',
    backgroundColor: 'rgba(79, 70, 229, 0.04)',
  },
  radarRingInner: {
    position: 'absolute',
    width: 104,
    height: 104,
    borderRadius: 52,
    borderWidth: 1,
    borderColor: 'rgba(0, 107, 86, 0.18)',
  },
  tilesLayer: {
    ...StyleSheet.absoluteFill,
  },
  mapTileImage: {
    position: 'absolute',
    width: TILE_SIZE,
    height: TILE_SIZE,
  },
  tileTintOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(250, 248, 255, 0.26)',
  },
  markersLayer: {
    ...StyleSheet.absoluteFill,
    zIndex: 2,
  },
  youPinWrap: {
    position: 'absolute',
    width: YOU_PIN_WIDTH,
    alignItems: 'center',
    zIndex: 4,
  },
  youPulseHalo: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(53, 37, 205, 0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  youPinCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.primary,
    borderWidth: 2,
    borderColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    ...elevation.shadowMd,
  },
  youLabelPill: {
    marginTop: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.96)',
    borderWidth: 1,
    borderColor: colors.surfaceContainer,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    maxWidth: YOU_PIN_WIDTH,
    ...elevation.shadowSm,
  },
  youLabelText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 10,
    color: colors.onSurface,
  },
  agentPinWrap: {
    position: 'absolute',
    width: AGENT_PIN_WIDTH,
    alignItems: 'center',
    zIndex: 3,
  },
  agentPinWrapSelected: {
    zIndex: 5,
  },
  agentPinHalo: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(0, 107, 86, 0.22)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  agentPinHaloSelected: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: 'rgba(53, 37, 205, 0.24)',
  },
  agentPinDot: {
    width: 13,
    height: 13,
    borderRadius: 6.5,
    backgroundColor: colors.secondary,
    borderWidth: 2.5,
    borderColor: colors.white,
    ...elevation.shadowSm,
  },
  agentPinDotSelected: {
    width: 15,
    height: 15,
    borderRadius: 7.5,
    backgroundColor: colors.primary,
  },
  agentPinPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.98)',
    borderWidth: 1.2,
    borderColor: 'rgba(0, 107, 86, 0.28)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    maxWidth: AGENT_PIN_WIDTH,
    ...elevation.shadowMd,
  },
  agentPinPillSelected: {
    backgroundColor: colors.primary,
    borderColor: colors.primaryDark,
  },
  agentPinName: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightSemibold,
    fontSize: 10,
    color: colors.onSurface,
    maxWidth: 64,
  },
  agentPinDist: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 10,
    color: colors.secondaryDark,
  },
  agentPinTextSelected: {
    color: colors.white,
  },
  agentPinDistSelected: {
    color: colors.primaryFixed,
  },
  mapTopRow: {
    position: 'absolute',
    top: 10,
    left: 10,
    right: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    zIndex: 6,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.96)',
    borderWidth: 1,
    borderColor: colors.surfaceContainer,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    ...elevation.shadowSm,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.secondary,
  },
  statusText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 11,
    color: colors.onSurface,
  },
  controlsCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  zoomGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.96)',
    borderWidth: 1,
    borderColor: colors.surfaceContainer,
    borderRadius: 999,
    overflow: 'hidden',
    ...elevation.shadowSm,
  },
  zoomBtn: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  zoomBtnText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightBold,
    fontSize: 15,
    lineHeight: 17,
    color: colors.onSurface,
  },
  zoomDivider: {
    width: 1,
    height: 16,
    backgroundColor: colors.surfaceContainerHigh,
  },
  refreshBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(255, 255, 255, 0.96)',
    borderWidth: 1,
    borderColor: colors.surfaceContainer,
    alignItems: 'center',
    justifyContent: 'center',
    ...elevation.shadowSm,
  },
  mapBottomRow: {
    position: 'absolute',
    bottom: 10,
    left: 10,
    right: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    zIndex: 6,
  },
  tagPill: {
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
    borderWidth: 1,
    borderColor: colors.surfaceContainer,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    ...elevation.shadowSm,
  },
  tagText: {
    fontFamily: typography.fontFamily,
    fontWeight: typography.weightSemibold,
    fontSize: 10,
    color: colors.onSurfaceVariant,
  },
});
