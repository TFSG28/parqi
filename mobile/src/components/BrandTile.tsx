import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { FONTS, softShadow } from '../theme/design';
import type { ThemeColors } from '../theme/colors';

export type BrandTileVariant = 'brand' | 'inverse' | 'blue' | 'soft';

interface BrandTileProps {
    size?: number;
    variant?: BrandTileVariant;
}

/**
 * O sinal "P" da Parqi: quadrado de cantos arredondados a ~22%.
 * - brand: azul no claro, laranja no escuro, com tinta legível
 * - inverse: superfície do cartão com o P na cor primária (marcador selecionado)
 * - blue: azul de marca fixo (cartões de identidade e detalhe)
 * - soft: fundo tonal com o P primário
 */
export function BrandTile({ size = 40, variant = 'brand' }: Readonly<BrandTileProps>) {
    const { colors } = useTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);

    const background =
        variant === 'blue'
            ? colors.heroBg
            : variant === 'inverse'
              ? colors.card
              : variant === 'soft'
                ? colors.primarySoft
                : colors.primary;
    const foreground =
        variant === 'blue' ? colors.white : variant === 'brand' ? colors.onPrimary : colors.primary;

    return (
        <View
            style={[
                styles.tile,
                {
                    width: size,
                    height: size,
                    borderRadius: Math.round(size * 0.22),
                    backgroundColor: background,
                },
            ]}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
        >
            <Text
                style={[
                    styles.letter,
                    { color: foreground, fontSize: Math.round(size * 0.64), lineHeight: size },
                ]}
            >
                P
            </Text>
        </View>
    );
}

/** Marca compacta dos cabeçalhos: tile + wordmark PARQI. */
export function BrandPill({
    size = 44,
    elevated = true,
}: Readonly<{ size?: number; elevated?: boolean }>) {
    const { colors, resolvedScheme } = useTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);
    const tile = Math.round(size * 0.64);

    return (
        <View
            style={[
                styles.pill,
                { height: size, borderRadius: size / 2 },
                elevated && [styles.pillElevated, softShadow(colors.shadow, 'card')],
            ]}
        >
            <BrandTile size={tile} />
            <Text style={[styles.wordmark, resolvedScheme === 'dark' && { color: colors.text }]}>
                PARQI
            </Text>
        </View>
    );
}

const createStyles = (colors: ThemeColors) =>
    StyleSheet.create({
        tile: {
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
        },
        letter: {
            fontFamily: FONTS.condensed,
            includeFontPadding: false,
            textAlign: 'center',
        },
        pill: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: 9,
            paddingLeft: 5,
            paddingRight: 14,
            backgroundColor: colors.card,
        },
        pillElevated: {
            borderWidth: 0,
        },
        wordmark: {
            fontFamily: FONTS.condensed,
            fontSize: 16,
            letterSpacing: 2.2,
            color: colors.primary,
        },
    });
