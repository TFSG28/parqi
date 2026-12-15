import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    KeyboardAvoidingView,
    Linking,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    View,
} from 'react-native';
import { Chip } from '../src/components/Chip';
import { PasswordInput } from '../src/components/PasswordInput';
import { useAuth } from '../src/context/AuthContext';
import { useTheme } from '../src/context/ThemeContext';
import { ApiError } from '../src/lib/api';
import { FONTS, softShadow } from '../src/theme/design';
import type { ThemeColors } from '../src/theme/colors';

type Mode = 'login' | 'register';

// GO_BACK falha quando o login é o primeiro ecrã da stack (ex.: após replace do guard)
function goBackSafe() {
    if (router.canGoBack()) {
        router.back();
    } else {
        router.replace('/');
    }
}

export default function LoginScreen() {
    const { login, register, user } = useAuth();
    const { colors } = useTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);

    const [mode, setMode] = useState<Mode>('login');
    const [name, setName] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        if (user) {
            goBackSafe();
        }
    }, [user]);

    const submit = async () => {
        const trimmedEmail = email.trim();
        if (mode === 'register' && name.trim().length < 3) {
            setError('Indica o teu nome (mín. 3 caracteres).');
            return;
        }
        if (!trimmedEmail.includes('@')) {
            setError('Introduz um email válido.');
            return;
        }
        if (password.length < 6) {
            setError('A palavra-passe deve ter pelo menos 6 caracteres.');
            return;
        }

        setBusy(true);
        setError(null);
        try {
            if (mode === 'login') {
                await login(trimmedEmail, password);
            } else {
                await register(name.trim(), trimmedEmail, password);
            }
            goBackSafe();
        } catch (e) {
            setError(e instanceof ApiError ? e.message : 'Não foi possível concluir. Tenta de novo.');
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
                <Text style={styles.headline}>
                    {mode === 'login' ? 'Bem-vindo de volta' : 'Junta-te à comunidade'}
                </Text>
                <Text style={styles.tagline}>
                    Encontra estacionamento e ajuda a comunidade a mantê-lo atualizado.
                </Text>

                <View style={styles.modeRow}>
                    <Chip label="Entrar" selected={mode === 'login'} onPress={() => { setMode('login'); setError(null); }} />
                    <Chip label="Criar conta" selected={mode === 'register'} onPress={() => { setMode('register'); setError(null); }} />
                </View>

                {mode === 'register' && (
                    <>
                        <Text style={styles.label}>Nome</Text>
                        <TextInput
                            style={styles.input}
                            value={name}
                            onChangeText={setName}
                            placeholder="O teu nome"
                            placeholderTextColor={colors.textMuted}
                            autoCapitalize="words"
                            autoComplete="name"
                        />
                    </>
                )}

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

                <Text style={styles.label}>Palavra-passe</Text>
                <PasswordInput
                    value={password}
                    onChangeText={setPassword}
                    placeholder="••••••••"
                    autoComplete={mode === 'register' ? 'new-password' : 'password'}
                />

                {error && (
                    <View style={styles.errorBox} accessibilityRole="alert">
                        <Text style={styles.error}>{error}</Text>
                    </View>
                )}

                {mode === 'login' && (
                    <Pressable
                        onPress={() => router.push('/forgot-password')}
                        hitSlop={8}
                        style={({ pressed }) => [styles.forgotWrap, pressed && styles.pressed]}
                    >
                        <Text style={styles.forgot}>Esqueceste-te da palavra-passe?</Text>
                    </Pressable>
                )}

                <Pressable
                    style={({ pressed }) => [
                        styles.submit,
                        softShadow(colors.accent, 'raised'),
                        busy && styles.disabled,
                        pressed && !busy && styles.pressed,
                    ]}
                    onPress={submit}
                    disabled={busy}
                >
                    {busy ? (
                        <ActivityIndicator color={colors.onAccent} />
                    ) : (
                        <Text style={styles.submitText}>
                            {mode === 'login' ? 'Entrar' : 'Criar conta'}
                        </Text>
                    )}
                </Pressable>

                {mode === 'register' && (
                    <>
                        <Text style={styles.hint}>
                            Ao criares conta aceitas os{' '}
                            <Text style={styles.link} onPress={() => Linking.openURL('https://parqi.pt/termos')}>
                                Termos e Condições
                            </Text>{' '}
                            e a{' '}
                            <Text style={styles.link} onPress={() => Linking.openURL('https://parqi.pt/privacidade')}>
                                Política de Privacidade
                            </Text>
                            .
                        </Text>
                        <Text style={styles.hint}>
                            Recebes um código por email para validar a conta antes de contribuir.
                        </Text>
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
    headline: {
        fontFamily: FONTS.condensed,
        fontSize: 36,
        lineHeight: 38,
        color: colors.text,
    },
    tagline: {
        marginTop: 6,
        marginBottom: 18,
        fontFamily: FONTS.regular,
        fontSize: 14,
        lineHeight: 21,
        color: colors.textMuted,
    },
    modeRow: {
        flexDirection: 'row',
        gap: 8,
        marginBottom: 10,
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
    disabled: {
        opacity: 0.6,
    },
    pressed: {
        opacity: 0.85,
        transform: [{ scale: 0.99 }],
    },
    hint: {
        marginTop: 16,
        fontFamily: FONTS.regular,
        fontSize: 12,
        lineHeight: 18,
        color: colors.textMuted,
        textAlign: 'center',
    },
    link: {
        fontFamily: FONTS.semibold,
        color: colors.primary,
    },
    forgotWrap: {
        alignSelf: 'flex-end',
        marginTop: 12,
    },
    forgot: {
        fontFamily: FONTS.semibold,
        fontSize: 13,
        color: colors.primary,
    },
});
