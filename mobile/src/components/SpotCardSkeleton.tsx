import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { SkeletonBox } from './SkeletonBox';
import { useTheme } from '../context/ThemeContext';
import { softShadow } from '../theme/design';
import type { ThemeColors } from '../theme/colors';

/**
 * Versão skeleton do cartão de lugar — replica o novo layout (tile tonal,
 * nome/meta/confiança e coluna direita) para evitar layout shift.
 */
export function SpotCardSkeleton() {
    const { colors } = useTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);

    return (
        <View
            style={[styles.card, softShadow(colors.shadow, 'card')]}
            importantForAccessibility="no-hide-descendants"
            accessibilityElementsHidden
        >
            <SkeletonBox width={56} height={56} borderRadius={18} />

            <View style={styles.info}>
                <View style={styles.row75}>
                    <SkeletonBox height={14} borderRadius={5} />
                </View>
                <View style={styles.gap} />
                <View style={styles.row55}>
                    <SkeletonBox height={11} borderRadius={5} />
                </View>
                <View style={styles.gap} />
                <View style={styles.row40}>
                    <SkeletonBox height={11} borderRadius={5} />
                </View>
            </View>

            <View style={styles.right}>
                <SkeletonBox height={14} width={44} borderRadius={5} />
                <View style={styles.gap} />
                <SkeletonBox height={28} width={28} borderRadius={14} />
            </View>
        </View>
    );
}

const createStyles = (colors: ThemeColors) =>
    StyleSheet.create({
        card: {
            flexDirection: 'row',
            alignItems: 'center',
            backgroundColor: colors.card,
            borderRadius: 24,
            padding: 14,
            gap: 12,
        },
        info: {
            flex: 1,
            gap: 3,
        },
        row75: {
            width: '75%',
        },
        row55: {
            width: '55%',
        },
        row40: {
            width: '40%',
        },
        gap: {
            height: 3,
        },
        right: {
            alignItems: 'flex-end',
            gap: 6,
        },
    });
