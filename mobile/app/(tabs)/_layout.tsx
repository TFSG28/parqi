import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ParqiHeader } from '../../src/components/ParqiHeader';
import { useTheme } from '../../src/context/ThemeContext';
import { FONTS, softShadow } from '../../src/theme/design';
import type { ThemeColors } from '../../src/theme/colors';

const TAB_META: Record<string, { icon: keyof typeof Ionicons.glyphMap; label: string }> = {
    index: { icon: 'navigate', label: 'Mapa' },
    inicio: { icon: 'search', label: 'Pesquisa' },
    add: { icon: 'add', label: '' },
    conta: { icon: 'person', label: 'Perfil' },
};

/** Props do tabBar extraídas do próprio Tabs (evita dependência direta). */
type TabBarProps = Parameters<NonNullable<React.ComponentProps<typeof Tabs>['tabBar']>>[0];

/** Barra flutuante em cápsula: item ativo expande com label, + central laranja. */
function FluidTabBar({ state, navigation }: Readonly<TabBarProps>) {
    const insets = useSafeAreaInsets();
    const { colors } = useTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);

    return (
        <View
            style={[styles.wrap, { paddingBottom: Math.max(insets.bottom, 10) }]}
            pointerEvents="box-none"
        >
            <View style={[styles.bar, softShadow(colors.shadow, 'floating')]}>
                {state.routes.map((route, index) => {
                    const meta = TAB_META[route.name];
                    if (!meta) return null;
                    const focused = state.index === index;

                    const onPress = () => {
                        const event = navigation.emit({
                            type: 'tabPress',
                            target: route.key,
                            canPreventDefault: true,
                        });
                        if (!focused && !event.defaultPrevented) {
                            navigation.navigate(route.name);
                        }
                    };

                    if (route.name === 'add') {
                        return (
                            <Pressable
                                key={route.key}
                                onPress={onPress}
                                style={({ pressed }) => [
                                    styles.addButton,
                                    softShadow(colors.accent, 'raised'),
                                    focused && styles.addButtonActive,
                                    pressed && styles.pressed,
                                ]}
                                accessibilityRole="button"
                                accessibilityLabel="Adicionar estacionamento"
                                accessibilityState={focused ? { selected: true } : {}}
                            >
                                <Ionicons name="add" size={26} color={colors.onAccent} />
                            </Pressable>
                        );
                    }

                    return (
                        <Pressable
                            key={route.key}
                            onPress={onPress}
                            style={({ pressed }) => [styles.item, pressed && styles.pressed]}
                            accessibilityRole="button"
                            accessibilityState={focused ? { selected: true } : {}}
                            accessibilityLabel={meta.label}
                        >
                            {focused ? (
                                <View style={styles.active}>
                                    <Ionicons name={meta.icon} size={20} color={colors.primary} />
                                    <Text style={styles.activeLabel}>{meta.label}</Text>
                                </View>
                            ) : (
                                <Ionicons name={meta.icon} size={21} color={colors.textMuted} />
                            )}
                        </Pressable>
                    );
                })}
            </View>
        </View>
    );
}

const renderTabBar = (props: TabBarProps) => <FluidTabBar {...props} />;
const renderHeader = () => <ParqiHeader />;

export default function TabsLayout() {
    return (
        <Tabs
            initialRouteName="index"
            tabBar={renderTabBar}
            screenOptions={{ header: renderHeader }}
        >
            <Tabs.Screen name="index" options={{ headerShown: false }} />
            <Tabs.Screen name="inicio" />
            <Tabs.Screen name="add" />
            <Tabs.Screen name="conta" />
        </Tabs>
    );
}

const createStyles = (colors: ThemeColors) =>
    StyleSheet.create({
        wrap: {
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 0,
            paddingHorizontal: 16,
        },
        bar: {
            height: 66,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderRadius: 26,
            backgroundColor: colors.card,
            paddingHorizontal: 10,
        },
        item: {
            width: 48,
            height: 44,
            alignItems: 'center',
            justifyContent: 'center',
        },
        active: {
            height: 44,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            paddingLeft: 10,
            paddingRight: 16,
            borderRadius: 18,
            backgroundColor: colors.primarySoft,
        },
        activeLabel: {
            fontFamily: FONTS.semibold,
            fontSize: 13,
            color: colors.primary,
        },
        addButton: {
            width: 48,
            height: 48,
            borderRadius: 18,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: colors.accent,
        },
        addButtonActive: {
            borderWidth: 2,
            borderColor: colors.text,
        },
        pressed: {
            opacity: 0.82,
            transform: [{ scale: 0.96 }],
        },
    });
