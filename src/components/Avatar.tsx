/**
 * BotBot avatars: colorful geometric shapes (circle, drop, diamond, clover,
 * blob, rounded square) with an optional little white face — the signature
 * look of the reference app.
 */

import { StyleSheet, View, type ViewStyle } from 'react-native';

import { AvatarColors } from '@/theme/tokens';
import type { AvatarSpec } from '@/types/models';

export interface AvatarProps {
  spec: AvatarSpec;
  size?: number;
  /** Small orange dot marking the primary bot. */
  badge?: boolean;
  /**
   * `shape` renders the colorful geometric shape itself (headers, pins).
   * `tile` renders a rounded-square tile with a white glyph inside (list rows,
   * matching the reference app's conversation list).
   */
  mode?: 'shape' | 'tile';
  style?: ViewStyle;
}

function Face({ size }: { size: number }) {
  const eye = Math.max(2, size * 0.09);
  const eyeTop = size * 0.36;
  const mouthW = size * 0.3;
  const mouthH = size * 0.15;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <View
        style={{
          position: 'absolute',
          left: size * 0.29,
          top: eyeTop,
          width: eye,
          height: eye * 1.3,
          borderRadius: eye,
          backgroundColor: '#FFFFFF',
        }}
      />
      <View
        style={{
          position: 'absolute',
          right: size * 0.29,
          top: eyeTop,
          width: eye,
          height: eye * 1.3,
          borderRadius: eye,
          backgroundColor: '#FFFFFF',
        }}
      />
      {size >= 36 && (
        <View
          style={{
            position: 'absolute',
            alignSelf: 'center',
            left: 0,
            right: 0,
            top: size * 0.54,
            width: mouthW,
            height: mouthH,
            borderBottomWidth: Math.max(1.5, size * 0.035),
            borderLeftWidth: Math.max(1.5, size * 0.035),
            borderRightWidth: Math.max(1.5, size * 0.035),
            borderBottomLeftRadius: mouthW / 2,
            borderBottomRightRadius: mouthW / 2,
            borderColor: '#FFFFFF',
            transform: [{ translateY: -mouthH / 4 }],
          }}
        />
      )}
    </View>
  );
}

function shapeStyle(spec: AvatarSpec, size: number): ViewStyle {
  const { shape } = spec;
  switch (shape) {
    case 'circle':
      return { width: size, height: size, borderRadius: size / 2 };
    case 'square':
      return { width: size, height: size, borderRadius: size * 0.28 };
    case 'drop':
      return {
        width: size,
        height: size,
        borderRadius: size / 2,
        borderBottomLeftRadius: size * 0.08,
        transform: [{ rotate: '-45deg' }],
        marginTop: size * 0.06,
      };
    case 'diamond':
      return {
        width: size * 0.74,
        height: size * 0.74,
        borderRadius: size * 0.12,
        transform: [{ rotate: '45deg' }],
      };
    case 'clover':
      return { width: size, height: size, borderRadius: 0, backgroundColor: 'transparent' };
    case 'blob':
      return {
        width: size,
        height: size,
        borderTopLeftRadius: size * 0.5,
        borderTopRightRadius: size * 0.42,
        borderBottomRightRadius: size * 0.5,
        borderBottomLeftRadius: size * 0.38,
      };
    default:
      return { width: size, height: size, borderRadius: size / 2 };
  }
}

function Clover({ size, color }: { size: number; color: string }) {
  const lobe = size * 0.58;
  const off = size * 0.21;
  const common: ViewStyle = { position: 'absolute', width: lobe, height: lobe, borderRadius: lobe / 2, backgroundColor: color };
  return (
    <View style={{ width: size, height: size }}>
      <View style={[common, { left: off, top: off }]} />
      <View style={[common, { right: off, top: off }]} />
      <View style={[common, { left: off, bottom: off }]} />
      <View style={[common, { right: off, bottom: off }]} />
    </View>
  );
}

function Glyph({ spec, size }: { spec: AvatarSpec; size: number }) {
  // White shape glyph used inside `tile` mode.
  const white = { backgroundColor: '#FFFFFF' } as ViewStyle;
  const s = size * 0.52;
  switch (spec.shape) {
    case 'circle':
      return <View style={[{ width: s, height: s, borderRadius: s / 2 }, white]} />;
    case 'square':
      return <View style={[{ width: s, height: s, borderRadius: s * 0.28 }, white]} />;
    case 'drop':
      return (
        <View
          style={[
            { width: s, height: s, borderRadius: s / 2, borderBottomLeftRadius: s * 0.08, transform: [{ rotate: '-45deg' }] },
            white,
          ]}
        />
      );
    case 'diamond':
      return <View style={[{ width: s * 0.74, height: s * 0.74, borderRadius: s * 0.12, transform: [{ rotate: '45deg' }] }, white]} />;
    case 'clover':
      return <Clover size={s} color="#FFFFFF" />;
    case 'blob':
      return (
        <View
          style={[
            {
              width: s,
              height: s,
              borderTopLeftRadius: s * 0.5,
              borderTopRightRadius: s * 0.42,
              borderBottomRightRadius: s * 0.5,
              borderBottomLeftRadius: s * 0.38,
            },
            white,
          ]}
        />
      );
    default:
      return <View style={[{ width: s, height: s, borderRadius: s / 2 }, white]} />;
  }
}

export function Avatar({ spec, size = 44, badge, mode = 'shape', style }: AvatarProps) {
  const palette = AvatarColors[spec.color];
  const isClover = spec.shape === 'clover';

  if (mode === 'tile') {
    return (
      <View style={[{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }, style]}>
        <View
          style={{
            width: size,
            height: size,
            borderRadius: size * 0.3,
            backgroundColor: palette.bg,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Glyph spec={spec} size={size} />
        </View>
        {badge ? <BadgeDot size={size} /> : null}
      </View>
    );
  }

  return (
    <View style={[{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }, style]}>
      {isClover ? (
        <Clover size={size} color={palette.bg} />
      ) : (
        <View style={[shapeStyle(spec, size), { backgroundColor: palette.bg, alignItems: 'center', justifyContent: 'center' }]}>
          {spec.face && <Face size={size} />}
        </View>
      )}
      {badge ? <BadgeDot size={size} /> : null}
    </View>
  );
}

function BadgeDot({ size }: { size: number }) {
  return (
    <View
      style={{
        position: 'absolute',
        right: -1,
        top: -1,
        width: size * 0.3,
        height: size * 0.3,
        borderRadius: size * 0.15,
        backgroundColor: '#F97316',
        borderWidth: 2,
        borderColor: '#FFFFFF',
      }}
    />
  );
}
