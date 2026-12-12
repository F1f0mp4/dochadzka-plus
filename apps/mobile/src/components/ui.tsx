import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, fontFamily, radii, sizes, spacing, type } from '@/theme';

export function Screen({ children, scroll = true }: { children: ReactNode; scroll?: boolean }) {
  const body = <View style={styles.screenBody}>{children}</View>;
  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      {scroll ? <ScrollView contentContainerStyle={{ flexGrow: 1 }}>{body}</ScrollView> : body}
    </SafeAreaView>
  );
}

export function Card({ children }: { children: ReactNode }) {
  return <View style={styles.card}>{children}</View>;
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled,
  loading,
}: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary';
  disabled?: boolean;
  loading?: boolean;
}) {
  const primary = variant === 'primary';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        primary ? styles.buttonPrimary : styles.buttonSecondary,
        pressed && { opacity: 0.85 },
        (disabled || loading) && { opacity: 0.5 },
      ]}
    >
      {loading ? (
        <ActivityIndicator color={primary ? colors.onPrimary : colors.primary} />
      ) : (
        <Text style={[styles.buttonText, { color: primary ? colors.onPrimary : colors.text }]}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}

export function Field({
  label,
  hint,
  error,
  ...props
}: TextInputProps & { label: string; hint?: string; error?: string }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={type.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.textSecondary}
        style={[styles.input, error ? { borderColor: colors.danger } : null]}
        {...props}
      />
      {error ? (
        <Text accessibilityRole="alert" style={[type.secondary, { color: colors.danger }]}>
          {error}
        </Text>
      ) : hint ? (
        <Text style={type.secondary}>{hint}</Text>
      ) : null}
    </View>
  );
}

export function Notice({
  children,
  tone = 'info',
}: {
  children: ReactNode;
  tone?: 'info' | 'success' | 'danger';
}) {
  const palette = {
    info: { bg: colors.primarySoft, fg: colors.primary },
    success: { bg: colors.successSoft, fg: colors.success },
    danger: { bg: colors.dangerSoft, fg: colors.danger },
  }[tone];
  return (
    <View style={[styles.notice, { backgroundColor: palette.bg }]}>
      <Text style={[type.body, { color: palette.fg, fontFamily: fontFamily.bodyMedium }]}>
        {children}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  screenBody: { flex: 1, padding: spacing.screenMobile, gap: 16 },
  card: { backgroundColor: colors.surface, borderRadius: radii.cardLg, padding: 20, gap: 12 },
  button: {
    minHeight: sizes.buttonMobilePrimary,
    borderRadius: radii.buttonLg,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  buttonPrimary: { backgroundColor: colors.primary },
  buttonSecondary: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.inputBorder,
  },
  buttonText: { fontFamily: fontFamily.bodySemibold, fontSize: 16 },
  input: {
    minHeight: sizes.touchMin + 4,
    borderRadius: radii.button,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    backgroundColor: colors.surface,
    paddingHorizontal: 14,
    fontFamily: fontFamily.body,
    fontSize: 16,
    color: colors.text,
  },
  notice: { borderRadius: radii.button, padding: 14 },
});

const STATUS_STYLE = {
  present: { bg: colors.successSoft, fg: colors.success },
  absent: { bg: colors.dangerSoft, fg: colors.danger },
  excused: { bg: colors.bg, fg: colors.textSecondary },
} as const;

/** Prítomnosť / Absencia / Ospravedlnené pill. */
export function StatusChip({
  status,
  label,
}: {
  status: keyof typeof STATUS_STYLE;
  label: string;
}) {
  const s = STATUS_STYLE[status];
  return (
    <View
      style={{
        backgroundColor: s.bg,
        borderRadius: radii.pill,
        paddingHorizontal: 10,
        paddingVertical: 4,
      }}
    >
      <Text style={{ fontFamily: fontFamily.bodySemibold, fontSize: 12, color: s.fg }}>
        {label}
      </Text>
    </View>
  );
}

/** Two-option segmented control with radio semantics. */
export function Segmented<K extends string>({
  options,
  value,
  onChange,
}: {
  options: { key: K; label: string }[];
  value: K;
  onChange: (k: K) => void;
}) {
  return (
    <View
      accessibilityRole="radiogroup"
      style={{
        flexDirection: 'row',
        backgroundColor: colors.track,
        borderRadius: radii.button,
        padding: 4,
        gap: 4,
      }}
    >
      {options.map((o) => {
        const active = o.key === value;
        return (
          <Pressable
            key={o.key}
            accessibilityRole="radio"
            accessibilityState={{ checked: active }}
            onPress={() => onChange(o.key)}
            style={{
              flex: 1,
              minHeight: sizes.touchMin - 4,
              borderRadius: radii.button - 4,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: active ? colors.surface : 'transparent',
            }}
          >
            <Text
              style={{
                fontFamily: fontFamily.bodySemibold,
                fontSize: 15,
                color: active ? colors.text : colors.textSecondary,
              }}
            >
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
