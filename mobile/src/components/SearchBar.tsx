import { Ionicons } from '@expo/vector-icons';
import { useMemo } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { FONTS, softShadow } from '../theme/design';
import type { ThemeColors } from '../theme/colors';

interface SearchBarProps {
    value: string;
    onChangeText: (text: string) => void;
    placeholder?: string;
}

/**
 * Barra de pesquisa fluida: cartão alto e arredondado, sem borda e com
 * sombra suave. O botão de limpar aparece só quando há texto.
 */
export function SearchBar({ value, onChangeText, placeholder = 'Procurar estacionamento…' }: SearchBarProps) {
    const { colors } = useTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);

    return (
        <View style={styles.wrapper}>
            <View style={[styles.bar, softShadow(colors.shadow, 'raised')]}>
                <Ionicons name="search" size={20} color={colors.textMuted} />
                <TextInput
                    style={styles.input}
                    value={value}
                    onChangeText={onChangeText}
                    placeholder={placeholder}
                    placeholderTextColor={colors.textMuted}
                    autoCapitalize="none"
                    autoCorrect={false}
                    returnKeyType="search"
                />
                {value.length > 0 && (
                    <Pressable
                        onPress={() => onChangeText('')}
                        style={({ pressed }) => [styles.clear, pressed && styles.pressed]}
                        accessibilityLabel="Limpar pesquisa"
                        hitSlop={8}
                    >
                        <Ionicons name="close" size={15} color={colors.textMuted} />
                    </Pressable>
                )}
            </View>
        </View>
    );
}

const createStyles = (colors: ThemeColors) =>
    StyleSheet.create({
        wrapper: {
            marginBottom: 2,
        },
        bar: {
            minHeight: 56,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 12,
            backgroundColor: colors.card,
            borderRadius: 22,
            paddingHorizontal: 18,
        },
        input: {
            flex: 1,
            fontFamily: FONTS.medium,
            fontSize: 15,
            color: colors.text,
            paddingVertical: 0,
        },
        clear: {
            width: 28,
            height: 28,
            borderRadius: 14,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: colors.surfaceMuted,
        },
        pressed: {
            opacity: 0.7,
        },
    });
