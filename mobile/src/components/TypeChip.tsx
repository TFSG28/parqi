import { StyleSheet, Text, View } from 'react-native';
import { alpha10, FONTS, TYPE_DESIGN, themedText } from '../theme/design';
import { useTheme } from '../context/ThemeContext';
import type { ParkingType } from '../types/parking';

/** Chip de tipo: texto semibold sobre fundo tonal da cor, em cápsula. */
export function TypeChip({ type }: Readonly<{ type: ParkingType }>) {
    const { resolvedScheme } = useTheme();
    const meta = TYPE_DESIGN[type];
    const textColor = themedText(meta.color, resolvedScheme);
    return (
        <View style={[styles.chip, { backgroundColor: alpha10(meta.color) }]}>
            <Text style={[styles.text, { color: textColor }]}>{meta.label}</Text>
        </View>
    );
}

const styles = StyleSheet.create({
    chip: {
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 999,
        alignSelf: 'flex-start',
    },
    text: {
        fontFamily: FONTS.semibold,
        fontSize: 11,
    },
});
