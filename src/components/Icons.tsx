import React from 'react';
import { StyleSheet, View } from 'react-native';

type IconProps = {
  color?: string;
  size?: number;
  filled?: boolean;
};

/** Bell icon for Notifications button in AppHeader. */
export function BellIcon({ color = '#464555', size = 20 }: IconProps) {
  const scale = size / 20;
  return (
    <View style={[styles.box, { width: size, height: size, transform: [{ scale }] }]}>
      <View style={[styles.bellBody, { borderColor: color }]} />
      <View style={[styles.bellBrim, { backgroundColor: color }]} />
      <View style={[styles.bellClapper, { backgroundColor: color }]} />
    </View>
  );
}

/** Person silhouette icon for Profile avatar button. */
export function PersonIcon({ color = '#FFFFFF', size = 18 }: IconProps) {
  const scale = size / 18;
  return (
    <View style={[styles.box, { width: size, height: size, transform: [{ scale }] }]}>
      <View style={[styles.personHead, { backgroundColor: color }]} />
      <View style={[styles.personShoulders, { backgroundColor: color }]} />
    </View>
  );
}

/** Location pin icon for Society Location Switcher. */
export function LocationPinIcon({ color = '#006B56', size = 22 }: IconProps) {
  const scale = size / 22;
  return (
    <View style={[styles.box, { width: size, height: size, transform: [{ scale }] }]}>
      <View style={[styles.pinHead, { backgroundColor: color }]}>
        <View style={styles.pinDot} />
      </View>
      <View style={[styles.pinTip, { borderTopColor: color }]} />
    </View>
  );
}

/** Small chevron down arrow. */
export function ChevronDownIcon({ color = '#464555', size = 16 }: IconProps) {
  const scale = size / 16;
  return (
    <View style={[styles.box, { width: size, height: size, transform: [{ scale }] }]}>
      <View
        style={[
          styles.chevronDown,
          { borderColor: color, transform: [{ rotate: '45deg' }] },
        ]}
      />
    </View>
  );
}

/** Swap / sync arrows icon. */
export function SwapIcon({ color = '#464555', size = 16 }: IconProps) {
  const scale = size / 16;
  return (
    <View style={[styles.box, { width: size, height: size, transform: [{ scale }] }]}>
      <View style={[styles.swapLineTop, { backgroundColor: color }]} />
      <View style={[styles.swapArrowRight, { borderLeftColor: color }]} />
      <View style={[styles.swapLineBottom, { backgroundColor: color }]} />
      <View style={[styles.swapArrowLeft, { borderRightColor: color }]} />
    </View>
  );
}

/** Verified shield icon for Kweecko Guarantee badge. */
export function ShieldCheckIcon({ color = '#4F46E5', size = 16 }: IconProps) {
  const scale = size / 16;
  return (
    <View style={[styles.box, { width: size, height: size, transform: [{ scale }] }]}>
      <View style={[styles.shieldBody, { backgroundColor: color }]}>
        <View style={styles.shieldCheck} />
      </View>
    </View>
  );
}

/** Checkmark icon. */
export function CheckIcon({ color = '#FFFFFF', size = 12 }: IconProps) {
  const scale = size / 12;
  return (
    <View style={[styles.box, { width: size, height: size, transform: [{ scale }] }]}>
      <View style={[styles.checkMark, { borderColor: color }]} />
    </View>
  );
}

/** Clock icon for service SLA / duration. */
export function ClockIcon({ color = '#464555', size = 12 }: IconProps) {
  const scale = size / 12;
  return (
    <View style={[styles.box, { width: size, height: size, transform: [{ scale }] }]}>
      <View style={[styles.clockRing, { borderColor: color }]}>
        <View style={[styles.clockHandV, { backgroundColor: color }]} />
        <View style={[styles.clockHandH, { backgroundColor: color }]} />
      </View>
    </View>
  );
}

/** Forward arrow icon. */
export function ArrowForwardIcon({ color = '#FFFFFF', size = 16 }: IconProps) {
  const scale = size / 16;
  return (
    <View style={[styles.box, { width: size, height: size, transform: [{ scale }] }]}>
      <View style={[styles.arrowShaft, { backgroundColor: color }]} />
      <View style={[styles.arrowHead, { borderColor: color }]} />
    </View>
  );
}

/** Close X icon. */
export function CloseIcon({ color = '#334155', size = 18 }: IconProps) {
  const scale = size / 18;
  return (
    <View style={[styles.box, { width: size, height: size, transform: [{ scale }] }]}>
      <View
        style={[
          styles.closeBar,
          { backgroundColor: color, transform: [{ rotate: '45deg' }] },
        ]}
      />
      <View
        style={[
          styles.closeBar,
          { backgroundColor: color, transform: [{ rotate: '-45deg' }] },
        ]}
      />
    </View>
  );
}

/** Chevron right icon for CTA buttons. */
export function ChevronRightIcon({ color = '#FFFFFF', size = 16 }: IconProps) {
  const scale = size / 16;
  return (
    <View style={[styles.box, { width: size, height: size, transform: [{ scale }] }]}>
      <View style={[styles.chevronRight, { borderColor: color }]} />
    </View>
  );
}

/** Star icon for agent ratings. */
export function StarIcon({ color = '#FF9900', size = 14 }: IconProps) {
  const scale = size / 14;
  return (
    <View style={[styles.box, { width: size, height: size, transform: [{ scale }] }]}>
      <View style={[styles.starTriUp, { borderBottomColor: color }]} />
      <View style={[styles.starTriDown, { borderTopColor: color }]} />
    </View>
  );
}

/** Navigation arrow icon for live location / distance pills. */
export function NearMeIcon({ color = '#464555', size = 14 }: IconProps) {
  const scale = size / 14;
  return (
    <View style={[styles.box, { width: size, height: size, transform: [{ scale }] }]}>
      <View style={[styles.nearMeTriangle, { borderBottomColor: color }]} />
    </View>
  );
}

/** Padlock icon for Step 2 payment confirmation. */
export function LockIcon({ color = '#FFFFFF', size = 16 }: IconProps) {
  const scale = size / 16;
  return (
    <View style={[styles.box, { width: size, height: size, transform: [{ scale }] }]}>
      <View style={[styles.lockShackle, { borderColor: color }]} />
      <View style={[styles.lockBody, { backgroundColor: color }]} />
    </View>
  );
}

/** Headset/Support icon for Society Help Desk card. */
export function SupportIcon({ color = '#3525CD', size = 18 }: IconProps) {
  const scale = size / 18;
  return (
    <View style={[styles.box, { width: size, height: size, transform: [{ scale }] }]}>
      <View style={[styles.headsetArc, { borderColor: color }]} />
      <View style={[styles.headsetCupLeft, { backgroundColor: color }]} />
      <View style={[styles.headsetCupRight, { backgroundColor: color }]} />
    </View>
  );
}

/** Home tab icon for AppFooter. */
export function HomeIcon({ color = '#4F46E5', size = 22, filled = false }: IconProps) {
  const scale = size / 22;
  const doorColor = filled ? '#FAF8FF' : color;
  return (
    <View style={[styles.box, { width: size, height: size, transform: [{ scale }] }]}>
      <View
        style={[
          styles.homeRoof,
          { borderBottomColor: color },
        ]}
      />
      <View
        style={[
          styles.homeBase,
          styles.homeBaseOutline,
          filled
            ? { backgroundColor: color, borderColor: color }
            : { borderColor: color },
        ]}>
        <View
          style={[
            styles.homeDoor,
            { backgroundColor: doorColor },
          ]}
        />
      </View>
    </View>
  );
}

/** Orders receipt tab icon for AppFooter. */
export function OrdersIcon({ color = '#464555', size = 22, filled = false }: IconProps) {
  const scale = size / 22;
  const lineColor = filled ? '#FAF8FF' : color;
  return (
    <View style={[styles.box, { width: size, height: size, transform: [{ scale }] }]}>
      <View
        style={[
          styles.sheetFrame,
          styles.sheetFrameOutline,
          filled
            ? { backgroundColor: color, borderColor: color }
            : { borderColor: color },
        ]}>
        <View style={[styles.sheetLine1, { backgroundColor: lineColor }]} />
        <View style={[styles.sheetLine2, { backgroundColor: lineColor }]} />
        <View style={[styles.sheetLine3, { backgroundColor: lineColor }]} />
      </View>
    </View>
  );
}

/** Settings gear tab icon for AppFooter. */
export function SettingsIcon({ color = '#464555', size = 22, filled = false }: IconProps) {
  const scale = size / 22;
  const rimBg = filled ? color : '#FAF8FF';
  const axleBg = filled ? '#FAF8FF' : color;
  return (
    <View style={[styles.box, { width: size, height: size, transform: [{ scale }] }]}>
      <View style={[styles.gearTooth, styles.gearToothH, { backgroundColor: color }]} />
      <View style={[styles.gearTooth, styles.gearToothV, { backgroundColor: color }]} />
      <View
        style={[
          styles.gearTooth,
          styles.gearToothDiag1,
          { backgroundColor: color },
        ]}
      />
      <View
        style={[
          styles.gearTooth,
          styles.gearToothDiag2,
          { backgroundColor: color },
        ]}
      />
      <View
        style={[
          styles.gearRim,
          {
            borderColor: color,
            backgroundColor: rimBg,
          },
        ]}
      />
      <View
        style={[
          styles.gearAxle,
          { backgroundColor: axleBg },
        ]}
      />
    </View>
  );
}

/** Pencil edit icon. */
export function EditIcon({ color = '#4F46E5', size = 14 }: IconProps) {
  const scale = size / 14;
  return (
    <View style={[styles.box, { width: size, height: size, transform: [{ scale }] }]}>
      <View
        style={[
          styles.editShaft,
          { backgroundColor: color, transform: [{ rotate: '-45deg' }] },
        ]}
      />
      <View
        style={[
          styles.editTip,
          { borderRightColor: color, transform: [{ rotate: '-45deg' }] },
        ]}
      />
    </View>
  );
}

/** Mobile handset / call icon. */
export function PhoneIcon({ color = '#4F46E5', size = 16 }: IconProps) {
  const scale = size / 16;
  return (
    <View style={[styles.box, { width: size, height: size, transform: [{ scale }] }]}>
      <View style={[styles.phoneFrame, { borderColor: color }]}>
        <View style={[styles.phoneBtn, { backgroundColor: color }]} />
      </View>
    </View>
  );
}

/** Apartment building icon for verified residence banner. */
export function ApartmentIcon({ color = '#4F46E5', size = 17 }: IconProps) {
  const scale = size / 17;
  return (
    <View style={[styles.box, { width: size, height: size, transform: [{ scale }] }]}>
      <View style={[styles.aptMain, { borderColor: color }]}>
        <View style={styles.aptWindowsRow}>
          <View style={[styles.aptWin, { backgroundColor: color }]} />
          <View style={[styles.aptWin, { backgroundColor: color }]} />
        </View>
        <View style={styles.aptWindowsRow}>
          <View style={[styles.aptWin, { backgroundColor: color }]} />
          <View style={[styles.aptWin, { backgroundColor: color }]} />
        </View>
      </View>
    </View>
  );
}

/** Wallet / UPI payments icon. */
export function WalletIcon({ color = '#4F46E5', size = 18 }: IconProps) {
  const scale = size / 18;
  return (
    <View style={[styles.box, { width: size, height: size, transform: [{ scale }] }]}>
      <View style={[styles.walletBody, { borderColor: color }]}>
        <View style={[styles.walletClasp, { backgroundColor: color }]} />
      </View>
    </View>
  );
}

/** Logout arrow-out-of-door icon. */
export function LogoutIcon({ color = '#BA1A1A', size = 18 }: IconProps) {
  const scale = size / 18;
  return (
    <View style={[styles.box, { width: size, height: size, transform: [{ scale }] }]}>
      <View style={[styles.logoutDoor, { borderColor: color }]} />
      <View style={[styles.logoutShaft, { backgroundColor: color }]} />
      <View style={[styles.logoutHead, { borderColor: color }]} />
    </View>
  );
}

/** Trash bin delete icon. */
export function TrashIcon({ color = '#BA1A1A', size = 16 }: IconProps) {
  const scale = size / 16;
  return (
    <View style={[styles.box, { width: size, height: size, transform: [{ scale }] }]}>
      <View style={[styles.trashHandle, { borderColor: color }]} />
      <View style={[styles.trashLid, { backgroundColor: color }]} />
      <View style={[styles.trashBin, { borderColor: color }]}>
        <View style={[styles.trashRib, { backgroundColor: color }]} />
        <View style={[styles.trashRib, { backgroundColor: color }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Bell
  bellBody: {
    width: 11,
    height: 11,
    borderTopLeftRadius: 6,
    borderTopRightRadius: 6,
    borderWidth: 1.8,
    borderBottomWidth: 0,
    marginTop: 1,
  },
  bellBrim: {
    width: 15,
    height: 2,
    borderRadius: 1,
  },
  bellClapper: {
    width: 4,
    height: 2.5,
    borderBottomLeftRadius: 2,
    borderBottomRightRadius: 2,
    marginTop: 1,
  },
  // Person
  personHead: {
    width: 6.5,
    height: 6.5,
    borderRadius: 3.25,
    marginBottom: 1.5,
  },
  personShoulders: {
    width: 12,
    height: 6,
    borderTopLeftRadius: 6,
    borderTopRightRadius: 6,
  },
  // Pin
  pinHead: {
    width: 13,
    height: 13,
    borderRadius: 6.5,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -2,
  },
  pinDot: {
    width: 4.5,
    height: 4.5,
    borderRadius: 2.25,
    backgroundColor: '#FFFFFF',
  },
  pinTip: {
    width: 0,
    height: 0,
    borderLeftWidth: 4.5,
    borderRightWidth: 4.5,
    borderTopWidth: 6,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    marginTop: -2,
  },
  // Chevron Down
  chevronDown: {
    width: 6.5,
    height: 6.5,
    borderRightWidth: 1.8,
    borderBottomWidth: 1.8,
    marginTop: -3,
  },
  // Swap
  swapLineTop: {
    position: 'absolute',
    top: 4.5,
    left: 2,
    width: 9,
    height: 1.6,
    borderRadius: 1,
  },
  swapArrowRight: {
    position: 'absolute',
    top: 2.8,
    right: 2,
    width: 0,
    height: 0,
    borderTopWidth: 2.6,
    borderBottomWidth: 2.6,
    borderLeftWidth: 4,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
  },
  swapLineBottom: {
    position: 'absolute',
    bottom: 4.5,
    right: 2,
    width: 9,
    height: 1.6,
    borderRadius: 1,
  },
  swapArrowLeft: {
    position: 'absolute',
    bottom: 2.8,
    left: 2,
    width: 0,
    height: 0,
    borderTopWidth: 2.6,
    borderBottomWidth: 2.6,
    borderRightWidth: 4,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
  },
  // Shield
  shieldBody: {
    width: 12,
    height: 13.5,
    borderTopLeftRadius: 3,
    borderTopRightRadius: 3,
    borderBottomLeftRadius: 7,
    borderBottomRightRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shieldCheck: {
    width: 6,
    height: 3.5,
    borderLeftWidth: 1.6,
    borderBottomWidth: 1.6,
    borderColor: '#FFFFFF',
    transform: [{ rotate: '-45deg' }, { translateY: -0.8 }],
  },
  // Check
  checkMark: {
    width: 7,
    height: 4,
    borderLeftWidth: 1.8,
    borderBottomWidth: 1.8,
    transform: [{ rotate: '-45deg' }, { translateY: -0.8 }],
  },
  // Clock
  clockRing: {
    width: 10.5,
    height: 10.5,
    borderRadius: 5.25,
    borderWidth: 1.3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  clockHandV: {
    position: 'absolute',
    width: 1.2,
    height: 3.2,
    top: 1.8,
    borderRadius: 1,
  },
  clockHandH: {
    position: 'absolute',
    width: 2.6,
    height: 1.2,
    right: 1.8,
    borderRadius: 1,
  },
  // Arrow
  arrowShaft: {
    width: 10,
    height: 1.8,
    borderRadius: 1,
    marginLeft: -2,
  },
  arrowHead: {
    position: 'absolute',
    right: 2.5,
    width: 6.5,
    height: 6.5,
    borderTopWidth: 1.8,
    borderRightWidth: 1.8,
    transform: [{ rotate: '45deg' }],
  },
  // Close
  closeBar: {
    position: 'absolute',
    width: 13,
    height: 2,
    borderRadius: 1,
  },
  // Chevron Right
  chevronRight: {
    width: 6.5,
    height: 6.5,
    borderTopWidth: 1.8,
    borderRightWidth: 1.8,
    transform: [{ rotate: '45deg' }],
    marginLeft: -2,
  },
  // Star
  starTriUp: {
    width: 0,
    height: 0,
    borderLeftWidth: 5,
    borderRightWidth: 5,
    borderBottomWidth: 8,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    marginTop: -1,
  },
  starTriDown: {
    position: 'absolute',
    width: 0,
    height: 0,
    borderLeftWidth: 5,
    borderRightWidth: 5,
    borderTopWidth: 8,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    top: 4.5,
  },
  // NearMe
  nearMeTriangle: {
    width: 0,
    height: 0,
    borderLeftWidth: 4.5,
    borderRightWidth: 4.5,
    borderBottomWidth: 10,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    transform: [{ rotate: '35deg' }],
  },
  // Lock
  lockShackle: {
    width: 7.5,
    height: 5.5,
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
    borderWidth: 1.8,
    borderBottomWidth: 0,
    marginBottom: -0.5,
  },
  lockBody: {
    width: 10.5,
    height: 7.5,
    borderRadius: 2,
  },
  // Support Headset
  headsetArc: {
    width: 13,
    height: 9,
    borderTopLeftRadius: 7,
    borderTopRightRadius: 7,
    borderWidth: 1.8,
    borderBottomWidth: 0,
  },
  headsetCupLeft: {
    position: 'absolute',
    left: 2,
    bottom: 3,
    width: 3,
    height: 5.5,
    borderRadius: 1.5,
  },
  headsetCupRight: {
    position: 'absolute',
    right: 2,
    bottom: 3,
    width: 3,
    height: 5.5,
    borderRadius: 1.5,
  },
  // Home
  homeRoof: {
    width: 0,
    height: 0,
    borderLeftWidth: 9.5,
    borderRightWidth: 9.5,
    borderBottomWidth: 7.5,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    marginBottom: -1,
  },
  homeBase: {
    width: 14,
    height: 10.5,
    borderBottomLeftRadius: 2,
    borderBottomRightRadius: 2,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  homeBaseOutline: {
    borderWidth: 1.8,
  },
  homeDoor: {
    width: 4.5,
    height: 5.5,
    borderTopLeftRadius: 1.5,
    borderTopRightRadius: 1.5,
  },
  // Orders
  sheetFrame: {
    width: 15,
    height: 17,
    borderRadius: 2.5,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2.5,
  },
  sheetFrameOutline: {
    borderWidth: 1.8,
  },
  sheetLine1: {
    width: 8.5,
    height: 1.6,
    borderRadius: 1,
  },
  sheetLine2: {
    width: 8.5,
    height: 1.6,
    borderRadius: 1,
  },
  sheetLine3: {
    width: 6,
    height: 1.6,
    borderRadius: 1,
    alignSelf: 'flex-start',
    marginLeft: 3.2,
  },
  // Settings
  gearTooth: {
    position: 'absolute',
    borderRadius: 1,
  },
  gearToothH: {
    width: 17,
    height: 3.4,
  },
  gearToothV: {
    width: 3.4,
    height: 17,
  },
  gearToothDiag1: {
    width: 17,
    height: 3.4,
    transform: [{ rotate: '45deg' }],
  },
  gearToothDiag2: {
    width: 17,
    height: 3.4,
    transform: [{ rotate: '-45deg' }],
  },
  gearRim: {
    position: 'absolute',
    width: 13,
    height: 13,
    borderRadius: 6.5,
    borderWidth: 1.8,
  },
  gearAxle: {
    position: 'absolute',
    width: 4.5,
    height: 4.5,
    borderRadius: 2.25,
  },
  // Edit Pencil
  editShaft: {
    width: 9,
    height: 2.5,
    borderRadius: 1,
  },
  editTip: {
    position: 'absolute',
    left: 1.5,
    bottom: 2,
    width: 0,
    height: 0,
    borderTopWidth: 2,
    borderBottomWidth: 2,
    borderRightWidth: 3.5,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
  },
  // Phone
  phoneFrame: {
    width: 9.5,
    height: 13.5,
    borderRadius: 2,
    borderWidth: 1.6,
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingBottom: 1.5,
  },
  phoneBtn: {
    width: 2.2,
    height: 2.2,
    borderRadius: 1.1,
  },
  // Apartment
  aptMain: {
    width: 11,
    height: 13.5,
    borderWidth: 1.6,
    borderTopLeftRadius: 2,
    borderTopRightRadius: 2,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2.2,
  },
  aptWindowsRow: {
    flexDirection: 'row',
    gap: 2.2,
  },
  aptWin: {
    width: 2.2,
    height: 2.2,
    borderRadius: 0.5,
  },
  // Wallet
  walletBody: {
    width: 14.5,
    height: 11.5,
    borderWidth: 1.6,
    borderRadius: 2.5,
    justifyContent: 'center',
    alignItems: 'flex-end',
    paddingRight: 2,
  },
  walletClasp: {
    width: 3,
    height: 3,
    borderRadius: 1.5,
  },
  // Logout
  logoutDoor: {
    position: 'absolute',
    left: 2,
    width: 7,
    height: 13,
    borderWidth: 1.7,
    borderRightWidth: 0,
    borderTopLeftRadius: 2,
    borderBottomLeftRadius: 2,
  },
  logoutShaft: {
    position: 'absolute',
    right: 3,
    width: 7.5,
    height: 1.8,
    borderRadius: 1,
  },
  logoutHead: {
    position: 'absolute',
    right: 2.5,
    width: 5,
    height: 5,
    borderTopWidth: 1.8,
    borderRightWidth: 1.8,
    transform: [{ rotate: '45deg' }],
  },
  // Trash
  trashHandle: {
    width: 5,
    height: 2.5,
    borderWidth: 1.4,
    borderBottomWidth: 0,
    borderTopLeftRadius: 1.5,
    borderTopRightRadius: 1.5,
  },
  trashLid: {
    width: 12,
    height: 1.8,
    borderRadius: 1,
    marginBottom: 1,
  },
  trashBin: {
    width: 10,
    height: 9,
    borderWidth: 1.5,
    borderTopWidth: 0,
    borderBottomLeftRadius: 2,
    borderBottomRightRadius: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2.2,
  },
  trashRib: {
    width: 1.4,
    height: 5.5,
    borderRadius: 0.7,
  },
});
