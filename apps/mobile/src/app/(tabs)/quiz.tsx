import { CameraView, useCameraPermissions } from 'expo-camera';
import { useFocusEffect, useRouter } from 'expo-router';
import { Radio, ScanLine } from 'lucide-react-native';
import { useCallback, useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslations } from 'use-intl';
import { Button, Card, Eyebrow, Field, Notice, Screen } from '@/components/ui';
import {
  findLiveSession,
  joinQuiz,
  parseJoinCode,
  type JoinResult,
  type LiveSession,
} from '@/lib/quiz';
import { colors, fontFamily, hairlineStrong, radii, type } from '@/theme';

/** S3 Pripojenie — suggested live session, 6-digit code or QR scan. */
export default function QuizScreen() {
  const t = useTranslations('student.quiz');
  const router = useRouter();
  const [live, setLive] = useState<LiveSession | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [scanning, setScanning] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let alive = true;
      findLiveSession().then((s) => alive && setLive(s));
      return () => {
        alive = false;
      };
    }, []),
  );

  const join = async (raw: string) => {
    const parsed = parseJoinCode(raw);
    if (!parsed) {
      setError(t('errors.invalid_code'));
      return;
    }
    setBusy(true);
    setError(null);
    const result: JoinResult = await joinQuiz(parsed);
    setBusy(false);
    if (result.ok) {
      setCode('');
      router.push({ pathname: '/quiz/[sessionId]', params: { sessionId: result.sessionId } });
    } else {
      setError(t(`errors.${result.error}`));
    }
  };

  return (
    <Screen>
      <View style={{ marginTop: 12, gap: 6 }}>
        <Eyebrow>{t('codeLabel')}</Eyebrow>
        <Text style={type.h1} accessibilityRole="header">
          {t('join')}
        </Text>
      </View>

      {live ? (
        <View style={styles.liveBanner} accessibilityRole="summary">
          <Radio color={colors.onLime} size={22} aria-hidden />
          <View style={{ flex: 1 }}>
            <Text style={styles.liveTitle}>{t('liveNow', { subject: live.subject ?? '' })}</Text>
            <Text style={styles.liveHint}>{t('liveHint')}</Text>
          </View>
        </View>
      ) : (
        <Card>
          <Text style={type.body}>{t('noLive')}</Text>
        </Card>
      )}

      <Card>
        <Field
          label={t('codeLabel')}
          placeholder={t('codePlaceholder')}
          value={code}
          onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 6))}
          keyboardType="number-pad"
          inputMode="numeric"
          autoComplete="one-time-code"
          textContentType="oneTimeCode"
          maxLength={6}
          returnKeyType="go"
          onSubmitEditing={() => void join(code)}
          style={styles.codeInput}
        />
        {error && <Notice tone="danger">{error}</Notice>}
        <Button
          label={t('submit')}
          onPress={() => void join(code)}
          disabled={code.length !== 6}
          loading={busy}
        />
        <Pressable
          accessibilityRole="button"
          onPress={() => setScanning(true)}
          style={({ pressed }) => [styles.scanButton, pressed && { opacity: 0.85 }]}
        >
          <ScanLine color={colors.text} size={22} aria-hidden />
          <Text style={styles.scanText}>{t('scan')}</Text>
        </Pressable>
      </Card>

      <Scanner
        visible={scanning}
        onClose={() => setScanning(false)}
        onCode={(value) => {
          setScanning(false);
          void join(value);
        }}
      />
    </Screen>
  );
}

function Scanner({
  visible,
  onClose,
  onCode,
}: {
  visible: boolean;
  onClose: () => void;
  onCode: (v: string) => void;
}) {
  const t = useTranslations('student.quiz');
  const [permission, requestPermission] = useCameraPermissions();
  const handled = useRef(false);

  return (
    <Modal
      visible={visible}
      animationType="slide"
      onShow={() => {
        handled.current = false;
        if (!permission?.granted) void requestPermission();
      }}
      onRequestClose={onClose}
    >
      <SafeAreaView style={styles.scanner}>
        <Text style={[type.h2, { color: colors.onPrimary, textAlign: 'center' }]}>
          {t('scanTitle')}
        </Text>
        <View style={styles.cameraFrame}>
          {permission?.granted ? (
            <CameraView
              style={StyleSheet.absoluteFill}
              facing="back"
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              onBarcodeScanned={({ data }) => {
                if (handled.current || !parseJoinCode(data)) return;
                handled.current = true;
                onCode(data);
              }}
            />
          ) : permission && !permission.canAskAgain ? (
            <Text style={[type.body, { color: colors.onNight, textAlign: 'center', padding: 20 }]}>
              {t('cameraDenied')}
            </Text>
          ) : null}
        </View>
        <Button label={t('cancel')} variant="secondary" onPress={onClose} />
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  liveBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.lime,
    borderRadius: radii.cardLg,
    padding: 16,
  },
  liveTitle: {
    fontFamily: fontFamily.heading,
    fontSize: 18,
    letterSpacing: -0.4,
    color: colors.onLime,
  },
  liveHint: { fontFamily: fontFamily.body, fontSize: 14, color: colors.onLime },
  codeInput: {
    fontFamily: fontFamily.monoMedium,
    fontSize: 32,
    letterSpacing: 8,
    textAlign: 'center',
    minHeight: 64,
  },
  scanButton: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: hairlineStrong,
  },
  scanText: { fontFamily: fontFamily.bodyMedium, fontSize: 16, color: colors.text },
  scanner: {
    flex: 1,
    backgroundColor: colors.night,
    padding: 20,
    gap: 20,
    justifyContent: 'center',
  },
  cameraFrame: {
    aspectRatio: 1,
    width: '100%',
    borderRadius: radii.cardLg,
    overflow: 'hidden',
    backgroundColor: '#000000',
    borderWidth: 2,
    borderColor: colors.lime,
    justifyContent: 'center',
  },
});
