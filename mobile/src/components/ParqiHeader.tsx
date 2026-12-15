import { Ionicons } from '@expo/vector-icons';
import { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../context/ThemeContext';
import { softShadow } from '../theme/design';
import type { ThemeColors } from '../theme/colors';
import { BrandPill } from './BrandTile';

/** Cabeçalho fluido: marca em cápsula + botão circular de tema. */
export function ParqiHeader() {
    const insets = useSafeAreaInsets();
    const { colors, resolvedScheme, setMode } = useTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);
    const isDark = resolvedScheme === 'dark';

    return (
        <View style={[styles.bar, { paddingTop: insets.top + 6 }]}>
            <BrandPill size={40} />
            <Pressable
                onPress={() => setMode(isDark ? 'light' : 'dark')}
                style={({ pressed }) => [
                    styles.toggle,
                    softShadow(colors.shadow, 'card'),
                    pressed && styles.pressed,
                ]}
                accessibilityRole="button"
                accessibilityLabel={isDark ? 'Mudar para tema claro' : 'Mudar para tema escuro'}
                hitSlop={10}
            >
                <Ionicons
                    name={isDark ? 'sunny-outline' : 'moon-outline'}
                    size={18}
                    color={colors.text}
                />
            </Pressable>
        </View>
    );
}

const createStyles = (colors: ThemeColors) =>
    StyleSheet.create({
        bar: {
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingHorizontal: 16,
            paddingBottom: 8,
            backgroundColor: colors.background,
        },
        toggle: {
            width: 40,
            height: 40,
            borderRadius: 20,
            backgroundColor: colors.card,
            alignItems: 'center',
            justifyContent: 'center',
        },
        pressed: {
            opacity: 0.82,
            transform: [{ scale: 0.96 }],
        },
    });
