import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import {
    Pressable,
    StyleSheet,
    TextInput,
    View,
    type TextInputProps,
} from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { FONTS } from '../theme/design';
import type { ThemeColors } from '../theme/colors';

/**
 * Campo de palavra-passe com toggle de visibilidade (olho), no mesmo
 * estilo fluido dos restantes inputs: superfície tonal, sem borda visível
 * e realce primário quando focado.
 */
export function PasswordInput(props: Readonly<TextInputProps>) {
    const { colors } = useTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);
    const [visible, setVisible] = useState(false);
    const [focused, setFocused] = useState(false);

    return (
        <View style={[styles.wrap, focused && styles.wrapFocused]}>
            <TextInput
                {...props}
                secureTextEntry={!visible}
                placeholderTextColor={colors.textMuted}
                onFocus={(event) => {
                    setFocused(true);
                    props.onFocus?.(event);
                }}
                onBlur={(event) => {
                    setFocused(false);
                    props.onBlur?.(event);
                }}
                style={[styles.input, props.style]}
            />
            <Pressable
                style={({ pressed }) => [styles.eye, pressed && styles.pressed]}
                onPress={() => setVisible((v) => !v)}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel={visible ? 'Ocultar palavra-passe' : 'Mostrar palavra-passe'}
            >
                <Ionicons
                    name={visible ? 'eye-off-outline' : 'eye-outline'}
                    size={19}
                    color={colors.textMuted}
                />
            </Pressable>
        </View>
    );
}

const createStyles = (colors: ThemeColors) =>
    StyleSheet.create({
        wrap: {
            marginTop: 4,
            borderRadius: 18,
            backgroundColor: colors.surfaceMuted,
            borderWidth: 1.5,
            borderColor: 'transparent',
        },
        wrapFocused: {
            borderColor: colors.primary,
        },
        input: {
            borderRadius: 18,
            paddingHorizontal: 16,
            paddingVertical: 14,
            paddingRight: 48,
            fontFamily: FONTS.medium,
            fontSize: 15,
            color: colors.text,
        },
        eye: {
            position: 'absolute',
            right: 8,
            top: 0,
            bottom: 0,
            justifyContent: 'center',
            paddingHorizontal: 8,
        },
        pressed: {
            opacity: 0.6,
        },
    });
