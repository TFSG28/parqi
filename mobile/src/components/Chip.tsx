import { useMemo } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { FONTS, softShadow } from '../theme/design';
import type { ThemeColors } from '../theme/colors';

interface ChipProps {
    label: string;
    selected: boolean;
    onPress: () => void;
}

/** Cápsula de filtro fluida: sem borda, sombra suave, ativa na cor primária. */
export function Chip({ label, selected, onPress }: ChipProps) {
    const { colors } = useTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);
    return (
        <Pressable
            onPress={onPress}
            style={({ pressed }) => [
                styles.chip,
                softShadow(colors.shadow, 'card'),
                selected && styles.chipSelected,
                pressed && styles.chipPressed,
            ]}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            hitSlop={8}
        >
            <Text style={[styles.label, selected && styles.labelSelected]}>{label}</Text>
        </Pressable>
    );
}

const createStyles = (colors: ThemeColors) =>
    StyleSheet.create({
        chip: {
            paddingHorizontal: 14,
            paddingVertical: 9,
            borderRadius: 999,
            backgroundColor: colors.card,
        },
        chipSelected: {
            backgroundColor: colors.primary,
            shadowColor: colors.primary,
            shadowOpacity: 0.28,
            shadowRadius: 12,
            shadowOffset: { width: 0, height: 6 },
            elevation: 4,
        },
        chipPressed: {
            opacity: 0.82,
            transform: [{ scale: 0.97 }],
        },
        label: {
            fontFamily: FONTS.semibold,
            fontSize: 13,
            color: colors.text,
        },
        labelSelected: {
            color: colors.onPrimary,
        },
    });
