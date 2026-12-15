import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    KeyboardAvoidingView,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    View,
} from 'react-native';
import { PasswordInput } from '../src/components/PasswordInput';
import { useTheme } from '../src/context/ThemeContext';
import { ApiError, authApi } from '../src/lib/api';
import { FONTS, softShadow } from '../src/theme/design';
import type { ThemeColors } from '../src/theme/colors';

type Step = 'email' | 'code';

const RESEND_LOCK_SECONDS = 60;

export default function ForgotPasswordScreen() {
    const { colors } = useTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);

    const [step, setStep] = useState<Step>('email');
    const [email, setEmail] = useState('');
    const [code, setCode] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [countdown, setCountdown] = useState(0);
    const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

    // Contagem decrescente para o botão "Reenviar" (paridade com o ecrã de verificação)
    useEffect(() => {
        if (countdown <= 0) {
            if (timerRef.current) {
                clearInterval(timerRef.current);
                timerRef.current = null;
            }
            return;
        }
        timerRef.current = setInterval(() => setCountdown((v) => v - 1), 1000);
        return () => {
            if (timerRef.current) {
                clearInterval(timerRef.current);
                timerRef.current = null;
            }
        };
    }, [countdown]);

    const requestCode = async () => {
        const trimmed = email.trim();
        if (!trimmed.includes('@')) {
            setError('Introduz um email válido.');
            return;
        }
        setBusy(true);
        setError(null);
        try {
            await authApi.forgotPassword(trimmed);
            setStep('code');
            setCountdown(RESEND_LOCK_SECONDS);
        } catch (e) {
            if (e instanceof ApiError && e.status === 429) {
                setCountdown(RESEND_LOCK_SECONDS);
            }
            setError(e instanceof ApiError ? e.message : 'Não foi possível pedir o código. Tenta de novo.');
        } finally {
            setBusy(false);
        }
    };

    const canResend = countdown <= 0 && !busy;

    const submitReset = async () => {
        if (code.length !== 6) {
            setError('O código tem 6 dígitos.');
            return;
        }
        if (password.length < 6) {
            setError('A palavra-passe deve ter pelo menos 6 caracteres.');
            return;
        }
        setBusy(true);
        setError(null);
        try {
            await authApi.resetPassword(email.trim(), code, password);
            Alert.alert('Palavra-passe alterada', 'Já podes entrar com a palavra-passe nova.', [
                { text: 'OK', onPress: () => router.back() },
            ]);
        } catch (e) {
            setError(e instanceof ApiError ? e.message : 'Não foi possível alterar. Tenta de novo.');
        } finally {
            setBusy(false);
        }
    };

    return (
        <KeyboardAvoidingView
            style={styles.flex}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
            <ScrollView
                style={styles.container}
                contentContainerStyle={styles.content}
                keyboardShouldPersistTaps="handled"
            >
                <Text style={styles.title}>Recuperar palavra-passe</Text>

                {step === 'email' ? (
                    <>
                        <Text style={styles.subtitle}>
                            Indica o email da tua conta. Se existir, recebes um código de 6 dígitos para
                            definires uma palavra-passe nova.
                        </Text>
                        <Text style={styles.label}>Email</Text>
                        <TextInput
                            style={styles.input}
                            value={email}
                            onChangeText={setEmail}
                            placeholder="email@exemplo.pt"
                            placeholderTextColor={colors.textMuted}
                            autoCapitalize="none"
                            autoCorrect={false}
                            keyboardType="email-address"
                            autoComplete="email"
                        />
                        {error && (
                            <View style={styles.errorBox} accessibilityRole="alert">
                                <Text style={styles.error}>{error}</Text>
                            </View>
                        )}
                        <Pressable
                            style={({ pressed }) => [
                                styles.submit,
                                softShadow(colors.accent, 'raised'),
                                busy && styles.disabled,
                                pressed && !busy && styles.pressed,
                            ]}
                            onPress={requestCode}
                            disabled={busy}
                        >
                            {busy ? (
                                <ActivityIndicator color={colors.onAccent} />
                            ) : (
                                <Text style={styles.submitText}>Enviar código</Text>
                            )}
                        </Pressable>
                    </>
                ) : (
                    <>
                        <Text style={styles.subtitle}>
                            Enviámos um código para <Text style={styles.email}>{email.trim()}</Text>. Introduz
                            o código e a palavra-passe nova.
                        </Text>
                        <Text style={styles.label}>Código</Text>
                        <TextInput
                            style={styles.input}
                            value={code}
                            onChangeText={(value) => setCode(value.replace(/[^0-9]/g, '').slice(0, 6))}
                            placeholder="••••••"
                            placeholderTextColor={colors.textMuted}
                            keyboardType="number-pad"
                            maxLength={6}
                        />
                        <Text style={styles.label}>Palavra-passe nova</Text>
                        <PasswordInput
                            value={password}
                            onChangeText={setPassword}
                            placeholder="••••••••"
                            autoComplete="new-password"
                        />
                        {error && (
                            <View style={styles.errorBox} accessibilityRole="alert">
                                <Text style={styles.error}>{error}</Text>
                            </View>
                        )}
                        <Pressable
                            style={({ pressed }) => [
                                styles.submit,
                                softShadow(colors.accent, 'raised'),
                                busy && styles.disabled,
                                pressed && !busy && styles.pressed,
                            ]}
                            onPress={submitReset}
                            disabled={busy}
                        >
                            {busy ? (
                                <ActivityIndicator color={colors.onAccent} />
                            ) : (
                                <Text style={styles.submitText}>Alterar palavra-passe</Text>
                            )}
                        </Pressable>
                        <Pressable
                            style={({ pressed }) => [styles.resend, pressed && styles.pressed]}
                            onPress={requestCode}
                            disabled={!canResend}
                            hitSlop={8}
                        >
                            <Ionicons
                                name="refresh"
                                size={16}
                                color={canResend ? colors.primary : colors.textMuted}
                            />
                            <Text style={[styles.resendText, !canResend && styles.resendDisabled]}>
                                {countdown > 0 ? `Reenviar código em ${countdown}s` : 'Reenviar código'}
                            </Text>
                        </Pressable>
                    </>
                )}
            </ScrollView>
        </KeyboardAvoidingView>
    );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
    flex: {
        flex: 1,
        backgroundColor: colors.background,
    },
    container: {
        flex: 1,
    },
    content: {
        paddingHorizontal: 20,
        paddingTop: 16,
        paddingBottom: 32,
    },
    title: {
        fontFamily: FONTS.condensed,
        fontSize: 34,
        lineHeight: 36,
        color: colors.text,
        marginBottom: 8,
    },
    subtitle: {
        marginTop: 4,
        marginBottom: 12,
        fontFamily: FONTS.regular,
        fontSize: 14,
        lineHeight: 21,
        color: colors.textMuted,
    },
    email: {
        fontFamily: FONTS.semibold,
        color: colors.text,
    },
    label: {
        marginTop: 14,
        marginBottom: 6,
        fontFamily: FONTS.semibold,
        fontSize: 12,
        letterSpacing: 0.4,
        color: colors.textMuted,
    },
    input: {
        borderRadius: 18,
        paddingHorizontal: 16,
        paddingVertical: 14,
        backgroundColor: colors.card,
        fontFamily: FONTS.medium,
        fontSize: 15,
        color: colors.text,
    },
    errorBox: {
        marginTop: 12,
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderRadius: 14,
        backgroundColor: colors.dangerSoft,
    },
    error: {
        fontFamily: FONTS.medium,
        fontSize: 13,
        color: colors.danger,
    },
    submit: {
        minHeight: 54,
        borderRadius: 18,
        backgroundColor: colors.accent,
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 22,
    },
    submitText: {
        fontFamily: FONTS.bold,
        fontSize: 15,
        color: colors.onAccent,
    },
    resend: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        marginTop: 18,
        paddingVertical: 8,
    },
    resendText: {
        fontFamily: FONTS.semibold,
        fontSize: 13,
        color: colors.primary,
    },
    resendDisabled: {
        color: colors.textMuted,
    },
    disabled: {
        opacity: 0.6,
    },
    pressed: {
        opacity: 0.85,
        transform: [{ scale: 0.99 }],
    },
});
