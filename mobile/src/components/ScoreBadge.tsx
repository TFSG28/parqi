import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { formatScore } from '../lib/geo';
import { FONTS, trustColor } from '../theme/design';
import type { ThemeColors } from '../theme/colors';

/** Badge da pontuação de confiança: tile tonal com o valor em Barlow. */
export function ScoreBadge({ score, large }: Readonly<{ score: number; large?: boolean }>) {
    const { colors } = useTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);
    const color = trustColor(score, colors.primary);

    return (
        <View
            style={[
                styles.badge,
                {
                    backgroundColor: color + '18',
                    width: large ? 56 : 44,
                    height: large ? 56 : 44,
                    borderRadius: large ? 18 : 14,
                },
            ]}
        >
            <Text style={[styles.text, { color, fontSize: large ? 21 : 15 }]}>
                {formatScore(score)}
            </Text>
        </View>
    );
}

const createStyles = (colors: ThemeColors) =>
    StyleSheet.create({
        badge: {
            alignItems: 'center',
            justifyContent: 'center',
            minWidth: 44,
        },
        text: {
            fontFamily: FONTS.extraBold,
            fontVariant: ['tabular-nums'],
        },
    });
