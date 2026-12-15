import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import {
    Pressable,
    StyleSheet,
    Text,
    View,
    type StyleProp,
    type ViewStyle,
} from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { FONTS, softShadow } from '../theme/design';
import type { ThemeColors } from '../theme/colors';
import type { MapLayer } from './OsmMap';

const STORAGE_KEY = 'parqi.map_layer';

const LAYER_OPTIONS: { id: MapLayer; label: string; swatch: string }[] = [
    { id: 'standard', label: 'Padrão', swatch: '#AAD3DF' },
    { id: 'satellite', label: 'Satélite', swatch: '#2F5D3A' },
    { id: 'dark', label: 'Escuro', swatch: '#14161C' },
    { id: 'light', label: 'Claro', swatch: '#F4F0E6' },
    { id: 'topo', label: 'Topo', swatch: '#E0C88F' },
];

function isMapLayer(value: string | null): value is MapLayer {
    return (
        value === 'standard' ||
        value === 'satellite' ||
        value === 'dark' ||
        value === 'light' ||
        value === 'topo'
    );
}

interface MapLayerPickerProps {
    onChange: (layer: MapLayer) => void;
    style?: StyleProp<ViewStyle>;
}

/** Botão flutuante de camadas: menu em cartão elevado, escolha persistida. */
export function MapLayerPicker({ onChange, style }: MapLayerPickerProps) {
    const { colors } = useTheme();
    const styles = createStyles(colors);
    const [open, setOpen] = useState(false);
    const [layer, setLayer] = useState<MapLayer>('standard');

    useEffect(() => {
        AsyncStorage.getItem(STORAGE_KEY)
            .then((value) => {
                if (isMapLayer(value)) {
                    setLayer(value);
                    onChange(value);
                }
            })
            .catch(() => {});
        // só na montagem; onChange é estável (setState do pai)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const select = (next: MapLayer) => {
        setLayer(next);
        setOpen(false);
        AsyncStorage.setItem(STORAGE_KEY, next).catch(() => {});
        onChange(next);
    };

    return (
        <View style={[styles.wrap, style]}>
            {open && (
                <View style={[styles.menu, softShadow(colors.shadow, 'floating')]}>
                    <Text style={styles.menuTitle}>Camadas do mapa</Text>
                    {LAYER_OPTIONS.map((opt) => {
                        const active = layer === opt.id;
                        return (
                            <Pressable
                                key={opt.id}
                                style={({ pressed }) => [
                                    styles.option,
                                    active && { backgroundColor: colors.primarySoft },
                                    pressed && styles.pressed,
                                ]}
                                onPress={() => select(opt.id)}
                            >
                                <View style={[styles.swatch, { backgroundColor: opt.swatch }]} />
                                <Text style={[styles.optionText, { color: active ? colors.primary : colors.text }]}>
                                    {opt.label}
                                </Text>
                                {active && <Ionicons name="checkmark" size={16} color={colors.primary} />}
                            </Pressable>
                        );
                    })}
                </View>
            )}
            <Pressable
                style={({ pressed }) => [styles.fab, softShadow(colors.shadow, 'raised'), pressed && styles.pressed]}
                onPress={() => setOpen((v) => !v)}
                accessibilityLabel="Camadas do mapa"
                accessibilityState={{ expanded: open }}
                hitSlop={6}
            >
                <Ionicons name="layers-outline" size={21} color={colors.primary} />
            </Pressable>
        </View>
    );
}

const createStyles = (colors: ThemeColors) =>
    StyleSheet.create({
        wrap: {
            alignItems: 'flex-end',
            gap: 10,
        },
        fab: {
            width: 48,
            height: 48,
            borderRadius: 24,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: colors.card,
        },
        menu: {
            borderRadius: 22,
            paddingVertical: 8,
            minWidth: 172,
            backgroundColor: colors.card,
        },
        menuTitle: {
            fontFamily: FONTS.semibold,
            fontSize: 10,
            textTransform: 'uppercase',
            letterSpacing: 0.8,
            color: colors.textMuted,
            paddingHorizontal: 14,
            paddingTop: 6,
            paddingBottom: 6,
        },
        option: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: 10,
            paddingHorizontal: 14,
            paddingVertical: 10,
            borderRadius: 14,
            marginHorizontal: 6,
        },
        swatch: {
            width: 18,
            height: 18,
            borderRadius: 6,
            borderWidth: 1,
            borderColor: 'rgba(0,0,0,0.12)',
        },
        optionText: {
            flex: 1,
            fontFamily: FONTS.semibold,
            fontSize: 13,
        },
        pressed: {
            opacity: 0.82,
            transform: [{ scale: 0.97 }],
        },
    });
