import { MaterialCommunityIcons } from '@expo/vector-icons';
import { createContext, useContext, useEffect, type ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, Text, View, type StyleProp, type TextProps, type TextStyle, type ViewStyle } from 'react-native';
import Animated, { interpolateColor, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { PressableScale } from '@/components/pressable-scale';
import type { CloseButtonProps, NextButtonProps, TextRole, WrappedTheme } from '@/components/wrapped/themes/types';
import type { CostumeKey } from '@/lib/costumes';
import { layoutMove, motion } from '@/theme/motion';

/**
 * Shared pieces for the Wrapped themes: the theme context, themed text, and plain versions of the
 * buttons, dots and frames that a theme can use as they are or replace with its own.
 */

export const WrappedThemeContext = createContext<WrappedTheme | null>(null);

export function useWrappedTheme(): WrappedTheme {
  const theme = useContext(WrappedThemeContext);
  if (!theme) throw new Error('useWrappedTheme outside a Wrapped theme');
  return theme;
}

/** The hero costume your character wears on the pages, in a theme with costumes; null otherwise. */
export const WrappedCostumeContext = createContext<CostumeKey | null>(null);
export const useWrappedCostume = () => useContext(WrappedCostumeContext);

/** Text in one of the theme's roles; `style` adds to it (alignment, a colour for emphasis). */
export function WText({ kind, style, ...rest }: TextProps & { kind: TextRole }) {
  const theme = useWrappedTheme();
  return <Text {...rest} style={[theme.text[kind], style]} />;
}

export type Chrome = {
  /** Button fill and its label colour. */
  button: string;
  onButton: string;
  buttonRadius: number;
  /** Extra button styling: a border, a hard shadow. */
  buttonStyle?: ViewStyle;
  /** Top-bar buttons. */
  roundFill: string;
  roundBorder: string;
  roundIcon: string;
  /** Page dots, resting and current. */
  dot: string;
  dotActive: string;
  /** Dot size, resting, and the current one's width. */
  dotSize: { width: number; height: number; activeWidth: number; radius: number };
  /** Frames round maps and cards. */
  frameFill: string;
  frameBorder: string;
  frameRadius: number;
};

/** A 52 high button with the app's press: dips on touch-down, springs back. */
export function makeNextButton(chrome: Chrome, label: () => TextStyle) {
  return function NextButton({ label: text, onPress, icon, loading, disabled }: NextButtonProps) {
    return (
      <PressableScale
        onPress={onPress}
        disabled={disabled || loading}
        pressedScale={0.97}
        accessibilityRole="button"
        accessibilityLabel={text}
        style={[
          styles.button,
          { backgroundColor: chrome.button, borderRadius: chrome.buttonRadius, opacity: disabled ? 0.5 : 1 },
          chrome.buttonStyle,
        ]}>
        {loading ? (
          <ActivityIndicator color={chrome.onButton} />
        ) : icon ? (
          <MaterialCommunityIcons name={icon} size={18} color={chrome.onButton} />
        ) : null}
        <Text style={[label(), { color: chrome.onButton }]}>{text}</Text>
      </PressableScale>
    );
  };
}

/** A 44 round button for the top bar. */
export function makeCloseButton(chrome: Chrome) {
  return function CloseButton({ onPress, icon, accessibilityLabel }: CloseButtonProps) {
    return (
      <PressableScale
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        pressedScale={0.92}
        style={[styles.round, { backgroundColor: chrome.roundFill, borderColor: chrome.roundBorder }]}>
        <MaterialCommunityIcons name={icon} size={20} color={chrome.roundIcon} />
      </PressableScale>
    );
  };
}

/** As on the recap: the current dot stretches into a pill, its colour fading across. */
export function makePageDot(chrome: Chrome) {
  const { width, height, activeWidth, radius } = chrome.dotSize;
  return function PageDot({ active }: { active: boolean }) {
    const on = useSharedValue(active ? 1 : 0);
    useEffect(() => {
      on.set(withTiming(active ? 1 : 0, motion.fade));
    }, [on, active]);
    const colour = useAnimatedStyle(() => ({
      backgroundColor: interpolateColor(on.value, [0, 1], [chrome.dot, chrome.dotActive]),
    }));
    return (
      <Animated.View
        layout={layoutMove}
        style={[{ width: active ? activeWidth : width, height, borderRadius: radius }, colour]}
      />
    );
  };
}

export function makeFrame(chrome: Chrome) {
  return function Frame({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
    return (
      <View
        style={[
          styles.frame,
          { backgroundColor: chrome.frameFill, borderColor: chrome.frameBorder, borderRadius: chrome.frameRadius },
          style,
        ]}>
        {children}
      </View>
    );
  };
}

const styles = StyleSheet.create({
  button: { height: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 24 },
  round: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  frame: { borderWidth: 1, overflow: 'hidden' },
});
