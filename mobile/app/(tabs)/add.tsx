import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import * as Location from 'expo-location';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    KeyboardAvoidingView,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppMap, type AppMapHandle } from '../../src/components/AppMap';
import { useAuth } from '../../src/context/AuthContext';
import { useTheme } from '../../src/context/ThemeContext';
import { ApiError, parkingApi } from '../../src/lib/api';
import { AMENITY_DESIGN, FONTS, softShadow, TYPE_DESIGN } from '../../src/theme/design';
import type { ThemeColors } from '../../src/theme/colors';
import type { CapacityRange, ParkingType } from '../../src/types/parking';

type Step = 1 | 2 | 3;

interface LatLng {
    latitude: number;
    longitude: number;
}

const DEFAULT_LOCATION: LatLng = { latitude: 38.7369, longitude: -9.1427 };

const STEPS: { id: Step; label: string }[] = [
    { id: 1, label: 'Localização' },
    { id: 2, label: 'Tipo' },
    { id: 3, label: 'Detalhes' },
];

const TYPE_OPTIONS: ParkingType[] = ['SURFACE', 'UNDERGROUND', 'MULTI_STORY', 'STREET'];

const CAPACITY_OPTIONS: { range: CapacityRange; label: string }[] = [
    { range: 'RANGE_1_5', label: '<5' },
    { range: 'RANGE_6_20', label: '6–20' },
    { range: 'RANGE_21_50', label: '21–50' },
    { range: 'RANGE_51_100', label: '51–100' },
    { range: 'RANGE_100_PLUS', label: '100+' },
];

export default function AddSpotScreen() {
    const { user } = useAuth();
    const { colors } = useTheme();
    const insets = useSafeAreaInsets();
    const navBottom = 66 + Math.max(insets.bottom, 10) + 12;
    const styles = useMemo(() => createStyles(colors, navBottom), [colors, navBottom]);
    const mapRef = useRef<AppMapHandle>(null);

    const [step, setStep] = useState<Step>(1);
    const [name, setName] = useState('');
    const [point, setPoint] = useState<LatLng | null>(null);
    const [spotType, setSpotType] = useState<ParkingType | null>(null);
    const [isFree, setIsFree] = useState<boolean | null>(null);
    const [capacity, setCapacity] = useState<CapacityRange | null>(null);
    const [amenities, setAmenities] = useState<Record<string, boolean>>({});
    const [confirmed, setConfirmed] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [submitted, setSubmitted] = useState(false);

    // Posição inicial = localização do utilizador (fallback Lisboa)
    useEffect(() => {
        (async () => {
            try {
                const perm = await Location.getForegroundPermissionsAsync();
                const status = perm.status === 'granted'
                    ? 'granted'
                    : (await Location.requestForegroundPermissionsAsync()).status;
                if (status === 'granted') {
                    const loc = await Location.getCurrentPositionAsync({});
                    setPoint({ latitude: loc.coords.latitude, longitude: loc.coords.longitude });
                }
            } catch {
                // fica o default
            }
        })();
    }, []);

    const location = point ?? DEFAULT_LOCATION;

    const toggleAmenity = (key: string) => {
        setAmenities((prev) => ({ ...prev, [key]: !prev[key] }));
    };

    const reset = () => {
        setSubmitted(false);
        setStep(1);
        setName('');
        setSpotType(null);
        setIsFree(null);
        setCapacity(null);
        setAmenities({});
        setConfirmed(false);
    };

    const canContinue = () => {
        if (step === 1) return name.trim().length >= 3 && point !== null;
        if (step === 2) return spotType !== null && isFree !== null;
        return confirmed;
    };

    const handleContinue = async () => {
        if (step < 3) {
            setStep((s) => (s + 1) as Step);
            return;
        }
        if (!user) {
            router.push('/login');
            return;
        }
        setSubmitting(true);
        try {
            await parkingApi.create({
                name: name.trim(),
                geometry: { type: 'Point', coordinates: [location.longitude, location.latitude] },
                parkingType: spotType!,
                capacityRange: capacity ?? undefined,
                isFree: isFree ?? undefined,
                hasEvCharging: amenities.hasEvCharging ?? false,
                hasDisabledSpaces: amenities.hasDisabledSpaces ?? false,
                hasPregnantSpaces: amenities.hasPregnantSpaces ?? false,
                isCovered: amenities.isCovered ?? false,
            });
            setSubmitted(true);
        } catch (error) {
            if (error instanceof ApiError && error.status === 409 && error.details?.existingId) {
                Alert.alert('Já existe', `${error.message} Ver o existente?`, [
                    { text: 'Cancelar', style: 'cancel' },
                    {
                        text: 'Ver',
                        onPress: () => router.replace(`/parking/${error.details!.existingId as string}`),
                    },
                ]);
            } else {
                Alert.alert(
                    'Erro',
                    error instanceof ApiError ? error.message : 'Não foi possível submeter o estacionamento.'
                );
            }
        } finally {
            setSubmitting(false);
        }
    };

    if (submitted) {
        return (
            <ScrollView
                style={styles.container}
                contentContainerStyle={[styles.successContent, { paddingBottom: navBottom + 24 }]}
            >
                <View style={styles.successIcon}>
                    <Ionicons name="checkmark" size={40} color={colors.primary} />
                </View>
                <Text style={styles.successTitle}>Submetido</Text>
                <Text style={styles.successSubtitle}>
                    O teu local foi enviado para validação pela comunidade.
                </Text>
                <View style={styles.successPill}>
                    <Ionicons name="time" size={13} color={colors.warning} />
                    <Text style={styles.successPillText}>Em revisão</Text>
                </View>
                <View style={styles.nextCard}>
                    {[
                        'Votos positivos aumentam a confiança (+1,5)',
                        'Votos negativos diminuem (−2,0)',
                        'Confiança ≥ 5 → estado Verificado',
                        'Aparece no mapa para toda a comunidade',
                    ].map((s, i) => (
                        <View key={s} style={styles.nextRow}>
                            <View style={styles.nextNumCircle}>
                                <Text style={styles.nextNum}>{i + 1}</Text>
                            </View>
                            <Text style={styles.nextText}>{s}</Text>
                        </View>
                    ))}
                </View>
                <Pressable
                    style={({ pressed }) => [styles.primaryBtn, styles.successCta, pressed && styles.pressed]}
                    onPress={reset}
                >
                    <Text style={styles.primaryBtnText}>Adicionar outro local</Text>
                </Pressable>
            </ScrollView>
        );
    }

    return (
        <KeyboardAvoidingView
            style={styles.container}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
            <View style={styles.header}>
                <View style={styles.titleRow}>
                    <Text style={styles.title}>Adicionar local</Text>
                    <Pressable
                        onPress={() => router.push('/contribute')}
                        hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel="Modo avançado: desenhar área ou via no mapa"
                        style={({ pressed }) => [styles.advancedPill, pressed && styles.pressed]}
                    >
                        <Ionicons name="pencil-outline" size={14} color={colors.primary} />
                        <Text style={styles.advancedLink}>Desenhar área</Text>
                    </Pressable>
                </View>
                <View style={styles.steps}>
                    {STEPS.map(({ id, label }) => (
                        <View key={id} style={styles.step}>
                            <View
                                style={[
                                    styles.stepSegment,
                                    { backgroundColor: id <= step ? colors.primary : colors.muted },
                                ]}
                            />
                            <Text style={[styles.stepLabel, id === step && styles.stepLabelActive]}>
                                {label}
                            </Text>
                        </View>
                    ))}
                </View>
            </View>

            <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent}>
                {step === 1 && (
                    <View style={styles.stepBody}>
                        <View style={[styles.mapCard, softShadow(colors.shadow, 'card')]}>
                            <AppMap
                                ref={mapRef}
                                center={location}
                                zoom={15}
                                markers={[{
                                    id: 'pin',
                                    ...location,
                                    color: colors.primary,
                                    textColor: colors.onPrimary,
                                }]}
                                brandColor={colors.primary}
                                accentColor={colors.accent}
                                onMapPress={(coord) => setPoint(coord)}
                                style={styles.map}
                            />
                        </View>
                        <Text style={styles.mapHint}>Toca no mapa para marcar a posição exata.</Text>

                        <View style={styles.fieldGroup}>
                            <Text style={styles.fieldLabel}>Nome do local</Text>
                            <TextInput
                                style={styles.input}
                                placeholder="ex.: Parque Marquês…"
                                placeholderTextColor={colors.textMuted}
                                value={name}
                                onChangeText={setName}
                                maxLength={120}
                            />
                        </View>

                        <View style={styles.coordRow}>
                            <View style={styles.fieldGroup}>
                                <Text style={styles.fieldLabel}>Latitude</Text>
                                <TextInput
                                    style={[styles.input, styles.coordInput]}
                                    value={location.latitude.toFixed(5)}
                                    editable={false}
                                />
                            </View>
                            <View style={styles.fieldGroup}>
                                <Text style={styles.fieldLabel}>Longitude</Text>
                                <TextInput
                                    style={[styles.input, styles.coordInput]}
                                    value={location.longitude.toFixed(5)}
                                    editable={false}
                                />
                            </View>
                        </View>
                    </View>
                )}

                {step === 2 && (
                    <View style={styles.stepBody}>
                        <Text style={styles.stepHint}>Tipo de estacionamento</Text>
                        <View style={styles.typeGrid}>
                            {TYPE_OPTIONS.map((t) => {
                                const active = spotType === t;
                                return (
                                    <Pressable
                                        key={t}
                                        onPress={() => setSpotType(t)}
                                        style={({ pressed }) => [
                                            styles.typeCard,
                                            active && styles.optionActive,
                                            pressed && styles.pressed,
                                        ]}
                                        accessibilityRole="button"
                                        accessibilityState={{ selected: active }}
                                    >
                                        <View style={[styles.typeIcon, active && styles.typeIconActive]}>
                                            <Ionicons
                                                name="location"
                                                size={19}
                                                color={active ? colors.primary : colors.textMuted}
                                            />
                                        </View>
                                        <Text style={[styles.typeLabel, active && styles.optionText]}>
                                            {TYPE_DESIGN[t].label}
                                        </Text>
                                        {active && (
                                            <Ionicons
                                                name="checkmark-circle"
                                                size={18}
                                                color={colors.primary}
                                                style={styles.optionCheck}
                                            />
                                        )}
                                    </Pressable>
                                );
                            })}
                        </View>

                        <Text style={styles.stepHint}>Tarifa</Text>
                        <View style={styles.pricingRow}>
                            {[{ v: true, label: 'Gratuito' }, { v: false, label: 'Pago' }].map(({ v, label }) => {
                                const active = isFree === v;
                                return (
                                    <Pressable
                                        key={label}
                                        onPress={() => setIsFree(v)}
                                        style={({ pressed }) => [
                                            styles.pricingBtn,
                                            active && styles.optionActive,
                                            pressed && styles.pressed,
                                        ]}
                                        accessibilityRole="button"
                                        accessibilityState={{ selected: active }}
                                    >
                                        <Text style={[styles.pricingText, active && styles.optionText]}>
                                            {label}
                                        </Text>
                                    </Pressable>
                                );
                            })}
                        </View>
                        {isFree === false && (
                            <TextInput
                                style={styles.input}
                                placeholder="ex.: €1,50/h"
                                placeholderTextColor={colors.textMuted}
                            />
                        )}

                        <Text style={styles.stepHint}>Capacidade</Text>
                        <View style={styles.capacityGrid}>
                            {CAPACITY_OPTIONS.map(({ range, label }) => {
                                const active = capacity === range;
                                return (
                                    <Pressable
                                        key={range}
                                        onPress={() => setCapacity(active ? null : range)}
                                        style={({ pressed }) => [
                                            styles.capacityBtn,
                                            active && styles.optionActive,
                                            pressed && styles.pressed,
                                        ]}
                                        accessibilityRole="button"
                                        accessibilityState={{ selected: active }}
                                    >
                                        <Text style={[styles.capacityText, active && styles.optionText]}>
                                            {label}
                                        </Text>
                                    </Pressable>
                                );
                            })}
                        </View>
                    </View>
                )}

                {step === 3 && (
                    <View style={styles.stepBody}>
                        <Text style={styles.stepHint}>Comodidades</Text>
                        <View style={styles.amenityGrid}>
                            {AMENITY_DESIGN.map(({ key, icon, label }) => {
                                const active = amenities[key] === true;
                                return (
                                    <Pressable
                                        key={key}
                                        onPress={() => toggleAmenity(key)}
                                        style={({ pressed }) => [
                                            styles.amenityCard,
                                            active && styles.optionActive,
                                            pressed && styles.pressed,
                                        ]}
                                        accessibilityRole="checkbox"
                                        accessibilityState={{ checked: active }}
                                    >
                                        <Ionicons
                                            name={icon}
                                            size={18}
                                            color={active ? colors.primary : colors.textMuted}
                                        />
                                        <Text style={[styles.amenityLabel, active && styles.optionText]}>
                                            {label}
                                        </Text>
                                        {active && (
                                            <Ionicons
                                                name="checkmark-circle"
                                                size={15}
                                                color={colors.primary}
                                                style={styles.amenityCheck}
                                            />
                                        )}
                                    </Pressable>
                                );
                            })}
                        </View>

                        <View style={styles.antiSpamCard}>
                            <Text style={styles.sectionLabel}>Verificação anti-spam</Text>
                            <Text style={styles.antiSpamText}>
                                Confirma que este estacionamento fica em Portugal e não numa autoestrada ou túnel.
                            </Text>
                            <Pressable
                                style={({ pressed }) => [styles.checkboxRow, pressed && styles.pressed]}
                                onPress={() => setConfirmed((c) => !c)}
                                accessibilityRole="checkbox"
                                accessibilityState={{ checked: confirmed }}
                            >
                                <View style={[styles.checkbox, confirmed && styles.checkboxChecked]}>
                                    {confirmed && (
                                        <Ionicons name="checkmark" size={13} color={colors.onPrimary} />
                                    )}
                                </View>
                                <Text style={styles.checkboxLabel}>
                                    Confirmo que este é um local de estacionamento válido em Portugal
                                </Text>
                            </Pressable>
                        </View>
                        {!user && (
                            <Text style={styles.authHint}>
                                Vais precisar de iniciar sessão para submeter.
                            </Text>
                        )}
                    </View>
                )}
            </ScrollView>

            {/* Ações fixas, acima da barra flutuante */}
            <View style={styles.actions}>
                {step > 1 && (
                    <Pressable
                        style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}
                        onPress={() => setStep((s) => (s - 1) as Step)}
                        hitSlop={8}
                    >
                        <Text style={styles.backBtnText}>Anterior</Text>
                    </Pressable>
                )}
                <Pressable
                    style={({ pressed }) => [
                        styles.primaryBtn,
                        styles.actionBtn,
                        (!canContinue() || submitting) && styles.btnDisabled,
                        pressed && !submitting && canContinue() && styles.pressed,
                    ]}
                    onPress={handleContinue}
                    disabled={!canContinue() || submitting}
                >
                    {submitting ? (
                        <ActivityIndicator color={colors.onAccent} />
                    ) : (
                        <>
                            <Text style={styles.primaryBtnText}>
                                {step === 3 ? 'Submeter' : 'Continuar'}
                            </Text>
                            <Ionicons name="arrow-forward" size={17} color={colors.onAccent} />
                        </>
                    )}
                </Pressable>
            </View>
        </KeyboardAvoidingView>
    );
}

const createStyles = (colors: ThemeColors, navBottom: number) => StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: colors.background,
    },
    header: {
        paddingHorizontal: 16,
        paddingTop: 10,
        paddingBottom: 12,
        gap: 14,
    },
    titleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
    },
    title: {
        fontFamily: FONTS.condensed,
        fontSize: 32,
        lineHeight: 34,
        color: colors.text,
    },
    advancedPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 999,
        backgroundColor: colors.primarySoft,
    },
    advancedLink: {
        fontFamily: FONTS.semibold,
        fontSize: 11,
        color: colors.primary,
    },
    steps: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 8,
    },
    step: {
        flex: 1,
        alignItems: 'center',
        gap: 5,
    },
    stepSegment: {
        height: 5,
        width: '100%',
        borderRadius: 3,
    },
    stepLabel: {
        fontFamily: FONTS.medium,
        fontSize: 10,
        color: colors.textMuted,
    },
    stepLabelActive: {
        fontFamily: FONTS.semibold,
        color: colors.primary,
    },
    body: {
        flex: 1,
    },
    bodyContent: {
        paddingHorizontal: 16,
        paddingBottom: 16,
    },
    stepBody: {
        gap: 14,
    },
    stepHint: {
        fontFamily: FONTS.semibold,
        fontSize: 11,
        textTransform: 'uppercase',
        letterSpacing: 1,
        color: colors.textMuted,
        marginTop: 2,
    },
    mapCard: {
        backgroundColor: colors.card,
        borderRadius: 26,
        overflow: 'hidden',
    },
    map: {
        height: 200,
    },
    mapHint: {
        fontFamily: FONTS.medium,
        fontSize: 11,
        color: colors.textMuted,
        marginTop: -4,
    },
    fieldGroup: {
        gap: 6,
    },
    fieldLabel: {
        fontFamily: FONTS.semibold,
        fontSize: 11,
        letterSpacing: 0.6,
        color: colors.textMuted,
    },
    input: {
        backgroundColor: colors.card,
        borderRadius: 18,
        paddingHorizontal: 16,
        paddingVertical: 14,
        fontFamily: FONTS.medium,
        fontSize: 15,
        color: colors.text,
    },
    coordRow: {
        flexDirection: 'row',
        gap: 12,
    },
    coordInput: {
        fontFamily: FONTS.medium,
        fontSize: 13,
        color: colors.textMuted,
    },
    typeGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
    },
    typeCard: {
        width: '47%',
        flexGrow: 1,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        padding: 14,
        borderRadius: 20,
        backgroundColor: colors.card,
    },
    optionActive: {
        backgroundColor: colors.primarySoft,
    },
    optionText: {
        color: colors.primary,
    },
    optionCheck: {
        marginLeft: 'auto',
    },
    typeIcon: {
        width: 38,
        height: 38,
        borderRadius: 13,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.surfaceMuted,
    },
    typeIconActive: {
        backgroundColor: colors.card,
    },
    typeLabel: {
        flexShrink: 1,
        fontFamily: FONTS.semibold,
        fontSize: 13,
        color: colors.text,
    },
    pricingRow: {
        flexDirection: 'row',
        gap: 10,
    },
    pricingBtn: {
        flex: 1,
        alignItems: 'center',
        paddingVertical: 15,
        borderRadius: 18,
        backgroundColor: colors.card,
    },
    pricingText: {
        fontFamily: FONTS.semibold,
        fontSize: 14,
        color: colors.text,
    },
    capacityGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
    },
    capacityBtn: {
        flexBasis: '30%',
        flexGrow: 1,
        alignItems: 'center',
        paddingVertical: 13,
        borderRadius: 16,
        backgroundColor: colors.card,
    },
    capacityText: {
        fontFamily: FONTS.semibold,
        fontSize: 13,
        color: colors.textMuted,
    },
    amenityGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
    },
    amenityCard: {
        width: '47%',
        flexGrow: 1,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 9,
        padding: 14,
        borderRadius: 18,
        backgroundColor: colors.card,
    },
    amenityLabel: {
        flexShrink: 1,
        fontFamily: FONTS.medium,
        fontSize: 12,
        color: colors.text,
    },
    amenityCheck: {
        marginLeft: 'auto',
    },
    antiSpamCard: {
        backgroundColor: colors.card,
        borderRadius: 22,
        padding: 16,
        gap: 10,
    },
    sectionLabel: {
        fontFamily: FONTS.bold,
        fontSize: 14,
        color: colors.text,
    },
    antiSpamText: {
        fontFamily: FONTS.regular,
        fontSize: 12,
        lineHeight: 18,
        color: colors.textMuted,
    },
    checkboxRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 11,
    },
    checkbox: {
        width: 22,
        height: 22,
        borderRadius: 7,
        backgroundColor: colors.surfaceMuted,
        alignItems: 'center',
        justifyContent: 'center',
    },
    checkboxChecked: {
        backgroundColor: colors.primary,
    },
    checkboxLabel: {
        flex: 1,
        fontFamily: FONTS.medium,
        fontSize: 12,
        lineHeight: 17,
        color: colors.text,
    },
    authHint: {
        fontFamily: FONTS.regular,
        fontSize: 12,
        color: colors.textMuted,
        textAlign: 'center',
    },
    actions: {
        flexDirection: 'row',
        gap: 12,
        paddingHorizontal: 16,
        paddingTop: 10,
        paddingBottom: navBottom,
    },
    backBtn: {
        flex: 1,
        minHeight: 54,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 18,
        backgroundColor: colors.card,
    },
    backBtnText: {
        fontFamily: FONTS.semibold,
        fontSize: 14,
        color: colors.text,
    },
    primaryBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        minHeight: 54,
        paddingHorizontal: 22,
        borderRadius: 18,
        backgroundColor: colors.accent,
    },
    actionBtn: {
        flex: 1,
    },
    btnDisabled: {
        opacity: 0.45,
    },
    pressed: {
        opacity: 0.86,
        transform: [{ scale: 0.99 }],
    },
    primaryBtnText: {
        fontFamily: FONTS.bold,
        fontSize: 15,
        color: colors.onAccent,
    },
    successContent: {
        padding: 24,
        paddingTop: 48,
        alignItems: 'center',
    },
    successIcon: {
        width: 88,
        height: 88,
        borderRadius: 30,
        backgroundColor: colors.primarySoft,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 20,
    },
    successTitle: {
        fontFamily: FONTS.condensed,
        fontSize: 34,
        color: colors.text,
        marginBottom: 6,
    },
    successSubtitle: {
        fontFamily: FONTS.regular,
        fontSize: 14,
        color: colors.textMuted,
        marginBottom: 14,
        textAlign: 'center',
        lineHeight: 21,
        maxWidth: 300,
    },
    successPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 13,
        paddingVertical: 7,
        borderRadius: 999,
        backgroundColor: colors.warningSoft,
        marginBottom: 24,
    },
    successPillText: {
        fontFamily: FONTS.semibold,
        fontSize: 12,
        color: colors.warning,
    },
    nextCard: {
        width: '100%',
        backgroundColor: colors.card,
        borderRadius: 24,
        padding: 18,
        gap: 12,
        marginBottom: 22,
    },
    nextRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    nextNumCircle: {
        width: 24,
        height: 24,
        borderRadius: 9,
        backgroundColor: colors.primarySoft,
        alignItems: 'center',
        justifyContent: 'center',
    },
    nextNum: {
        fontFamily: FONTS.bold,
        fontSize: 11,
        color: colors.primary,
    },
    nextText: {
        flex: 1,
        fontFamily: FONTS.regular,
        fontSize: 13,
        lineHeight: 18,
        color: colors.textMuted,
    },
    successCta: {
        width: '100%',
    },
});
