import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    AccessibilityInfo,
    Animated,
    Dimensions,
    FlatList,
    Pressable,
    StyleSheet,
    Text,
    View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../context/ThemeContext';
import { FONTS, softShadow } from '../theme/design';
import type { ThemeColors } from '../theme/colors';
import { BrandPill } from './BrandTile';

const STORAGE_KEY = 'parqi.onboarding_done';
const { width: SCREEN_WIDTH } = Dimensions.get('window');

interface Step {
    icon: keyof typeof Ionicons.glyphMap;
    title: string;
    description: string;
}

const STEPS: Step[] = [
    {
        icon: 'search',
        title: 'Encontra estacionamento',
        description: 'Vê os lugares disponíveis perto de ti, com distância, tipo e confiança da comunidade.',
    },
    {
        icon: 'thumbs-up',
        title: 'Vota e verifica',
        description:
            'Confirma se um lugar existe ou reporta se está errado. A confiança (0–10) sobe com os votos; lugares com 5+ ficam verificados.',
    },
    {
        icon: 'add-circle',
        title: 'Contribui',
        description: 'Adiciona lugares que não existem no mapa. A comunidade agradece.',
    },
];

interface OnboardingProps {
    onDone: () => void;
}

export function Onboarding({ onDone }: OnboardingProps) {
    const insets = useSafeAreaInsets();
    const { colors } = useTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);
    const [current, setCurrent] = useState(0);
    const fade = useRef(new Animated.Value(1)).current;
    const slideAnim = useRef(new Animated.Value(1)).current;
    const listRef = useRef<FlatList<Step>>(null);

    // Animação de entrada (montagem + mudança de slide); respeita movimento reduzido
    useEffect(() => {
        AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
            if (reduce) {
                slideAnim.setValue(1);
                return;
            }
            slideAnim.setValue(0);
            Animated.spring(slideAnim, {
                toValue: 1,
                tension: 80,
                friction: 12,
                useNativeDriver: true,
            }).start();
        });
    }, [current, slideAnim]);

    const finish = useCallback(async () => {
        await AsyncStorage.setItem(STORAGE_KEY, '1');
        onDone();
    }, [onDone]);

    const goTo = (index: number) => {
        listRef.current?.scrollToIndex({ index, animated: true });
        setCurrent(index);
    };

    return (
        <Animated.View style={[styles.overlay, { opacity: fade, paddingTop: insets.top }]}>
            <View style={[styles.topBar, { top: insets.top + 10 }]} pointerEvents="box-none">
                <BrandPill size={40} />
                <Pressable
                    style={({ pressed }) => [styles.skip, pressed && styles.pressed]}
                    onPress={finish}
                    accessibilityLabel="Saltar introdução"
                    hitSlop={10}
                >
                    <Text style={styles.skipText}>Saltar</Text>
                </Pressable>
            </View>

            <FlatList
                ref={listRef}
                data={STEPS}
                horizontal
                pagingEnabled
                showsHorizontalScrollIndicator={false}
                onMomentumScrollEnd={(e) => {
                    const idx = Math.round(e.nativeEvent.contentOffset.x / SCREEN_WIDTH);
                    setCurrent(idx);
                }}
                keyExtractor={(_, i) => String(i)}
                renderItem={({ item, index }) => {
                    const isActive = index === current;
                    const translateY = isActive ? slideAnim.interpolate({
                        inputRange: [0, 1],
                        outputRange: [16, 0],
                    }) : 0;
                    return (
                        <View style={[styles.slide, { width: SCREEN_WIDTH }]}>
                            <Animated.View
                                style={[
                                    styles.iconCircle,
                                    softShadow(colors.shadow, 'raised'),
                                    { transform: [{ translateY }] },
                                ]}
                            >
                                <Ionicons name={item.icon} size={38} color={colors.primary} />
                            </Animated.View>
                            <Animated.Text style={[styles.title, { transform: [{ translateY }] }]}>
                                {item.title}
                            </Animated.Text>
                            <Animated.Text style={[styles.desc, { transform: [{ translateY }] }]}>
                                {item.description}
                            </Animated.Text>
                        </View>
                    );
                }}
            />

            {/* Dots + CTA */}
            <View style={[styles.footer, { paddingBottom: insets.bottom + 28 }]}>
                <View style={styles.dots}>
                    {STEPS.map((_, i) => (
                        <View
                            key={i}
                            style={[styles.dot, i === current && styles.dotActive]}
                        />
                    ))}
                </View>

                {current < STEPS.length - 1 ? (
                    <Pressable
                        style={({ pressed }) => [styles.nextBtn, pressed && styles.pressed]}
                        onPress={() => goTo(current + 1)}
                        accessibilityLabel="Próximo passo"
                    >
                        <Text style={styles.nextText}>Seguinte</Text>
                        <Ionicons name="arrow-forward" size={18} color={colors.onPrimary} />
                    </Pressable>
                ) : (
                    <Pressable
                        style={({ pressed }) => [
                            styles.nextBtn,
                            styles.doneBtn,
                            softShadow(colors.accent, 'raised'),
                            pressed && styles.pressed,
                        ]}
                        onPress={finish}
                        accessibilityLabel="Começar a usar o Parqi"
                    >
                        <Text style={[styles.nextText, { color: colors.onAccent }]}>Começar</Text>
                        <Ionicons name="sparkles" size={18} color={colors.onAccent} />
                    </Pressable>
                )}
            </View>
        </Animated.View>
    );
}

const createStyles = (colors: ThemeColors) =>
    StyleSheet.create({
        overlay: {
            ...StyleSheet.absoluteFill,
            backgroundColor: colors.background,
            zIndex: 100,
        },
        topBar: {
            position: 'absolute',
            left: 16,
            right: 16,
            zIndex: 10,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
        },
        skip: {
            paddingVertical: 8,
            paddingHorizontal: 14,
            borderRadius: 999,
            backgroundColor: colors.card,
        },
        skipText: {
            fontFamily: FONTS.semibold,
            fontSize: 13,
            color: colors.textMuted,
        },
        pressed: {
            opacity: 0.82,
            transform: [{ scale: 0.98 }],
        },
        slide: {
            flex: 1,
            alignItems: 'center',
            justifyContent: 'center',
            paddingHorizontal: 32,
            gap: 14,
        },
        iconCircle: {
            width: 96,
            height: 96,
            borderRadius: 30,
            backgroundColor: colors.primarySoft,
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: 12,
        },
        title: {
            fontFamily: FONTS.condensed,
            fontSize: 34,
            lineHeight: 36,
            color: colors.text,
            textAlign: 'center',
            letterSpacing: -0.3,
        },
        desc: {
            fontFamily: FONTS.regular,
            fontSize: 15,
            color: colors.textMuted,
            textAlign: 'center',
            lineHeight: 22,
            maxWidth: 300,
        },
        footer: {
            alignItems: 'center',
            gap: 22,
        },
        dots: {
            flexDirection: 'row',
            gap: 8,
        },
        dot: {
            width: 8,
            height: 8,
            borderRadius: 4,
            backgroundColor: colors.muted,
        },
        dotActive: {
            backgroundColor: colors.primary,
            width: 24,
        },
        nextBtn: {
            minHeight: 54,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            paddingHorizontal: 40,
            borderRadius: 18,
            backgroundColor: colors.primary,
        },
        doneBtn: {
            backgroundColor: colors.accent,
        },
        nextText: {
            fontFamily: FONTS.bold,
            fontSize: 15,
            color: colors.onPrimary,
        },
    });
