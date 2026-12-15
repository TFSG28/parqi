import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { JSX, useCallback, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
    ActivityIndicator,
    Alert,
    Modal,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    Switch,
    View,
} from 'react-native';
import { Chip } from '../src/components/Chip';
import { useTheme } from '../src/context/ThemeContext';
import { useAuth } from '../src/context/AuthContext';
import type { MapProvider } from '../src/components/AppMap';
import { ApiError, parkingApi } from '../src/lib/api';
import { formatScore, STATUS_META, TYPE_META } from '../src/lib/geo';
import { FONTS, softShadow } from '../src/theme/design';
import type { ThemeColors } from '../src/theme/colors';
import type { ParkingSpot, ParkingSuggestion } from '../src/types/parking';

type Tab = 'contributions' | 'suggestions';
const PROVIDER_STORAGE_KEY = 'parqi.map_provider';

interface PendingAction {
    kind: 'spot' | 'suggestion';
    id: string;
    action: 'APPROVE' | 'REJECT';
}

/** Resumo legível do diff de uma sugestão (campos alterados). */
function summarizeSuggestion(data: Record<string, unknown>): string[] {
    const parts: string[] = [];
    if (typeof data.name === 'string') parts.push(`Nome: ${data.name}`);
    if (data.description !== undefined) parts.push('Descrição alterada');
    if (typeof data.parkingType === 'string') parts.push(`Tipo: ${TYPE_META[data.parkingType as keyof typeof TYPE_META]?.label ?? data.parkingType}`);
    if (data.capacityRange) parts.push(`Lotação: ${data.capacityRange}`);
    if (data.isFree !== undefined) parts.push(data.isFree ? 'Gratuito' : 'Pago');
    if (data.hasPregnantSpaces === true) parts.push('Lugares grávidas');
    if (data.hasDisabledSpaces === true) parts.push('Mobilidade reduzida');
    if (data.hasEvCharging === true) parts.push('Carregamento elétrico');
    if (data.isCovered === true) parts.push('Coberto');
    return parts;
}

export default function AdminScreen() {
    const { colors } = useTheme();
    const { user } = useAuth();
    const styles = useMemo(() => createStyles(colors), [colors]);

    const [tab, setTab] = useState<Tab>('contributions');
    const [queue, setQueue] = useState<ParkingSpot[]>([]);
    const [suggestions, setSuggestions] = useState<ParkingSuggestion[]>([]);
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
    const [reason, setReason] = useState('');
    const [mapProvider, setMapProvider] = useState<MapProvider>('osm');

    useEffect(() => {
        AsyncStorage.getItem(PROVIDER_STORAGE_KEY).then((value) => {
            if (value === 'osm' || value === 'mapbox') setMapProvider(value);
        }).catch(() => {});
    }, []);

    const changeMapProvider = (enabled: boolean) => {
        if (user?.role !== 'ADMIN') return;
        const next: MapProvider = enabled ? 'mapbox' : 'osm';
        setMapProvider(next);
        AsyncStorage.setItem(PROVIDER_STORAGE_KEY, next).catch(() => {});
    };

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const [q, s] = await Promise.all([
                parkingApi.moderationQueue(1, 50),
                parkingApi.listSuggestions('PENDING', 1, 50),
            ]);
            setQueue(q);
            setSuggestions(s);
        } catch (error) {
            Alert.alert('Erro', error instanceof ApiError ? error.message : 'Não foi possível carregar a fila.');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    const decide = async () => {
        if (!pendingAction) return;
        setBusy(true);
        try {
            if (pendingAction.kind === 'spot') {
                await parkingApi.moderate(pendingAction.id, pendingAction.action, reason.trim() || undefined);
            } else {
                await parkingApi.decideSuggestion(pendingAction.id, pendingAction.action, reason.trim() || undefined);
            }
            setReason('');
            setPendingAction(null);
            await load();
        } catch (error) {
            Alert.alert('Erro', error instanceof ApiError ? error.message : 'Não foi possível decidir.');
        } finally {
            setBusy(false);
        }
    };

    const statusColor = (status: ParkingSpot['status']) => colors[STATUS_META[status].colorKey];

    /** Suspende a conta do autor da contribuição (bloqueia login e ações). */
    const confirmBan = (userId: string) => {
        Alert.alert(
            'Suspender autor?',
            'O utilizador deixa de poder entrar, contribuir ou votar. Podes reativar mais tarde pela API.',
            [
                { text: 'Cancelar', style: 'cancel' },
                {
                    text: 'Suspender',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            await parkingApi.setUserActive(userId, false);
                            Alert.alert('Conta suspensa', 'O autor já não pode usar a conta.');
                        } catch (error) {
                            Alert.alert(
                                'Erro',
                                error instanceof ApiError ? error.message : 'Não foi possível suspender.'
                            );
                        }
                    },
                },
            ]
        );
    };

    const modalTitle = pendingAction
        ? `${pendingAction.action === 'APPROVE' ? 'Aprovar' : 'Rejeitar'} ${pendingAction.kind === 'spot' ? 'contribuição' : 'sugestão'}`
        : '';

    const modalHint = pendingAction?.action === 'APPROVE'
        ? 'Motivo (opcional):'
        : 'Motivo (recomendado, o autor recebe-o na notificação):';

    let content: JSX.Element | JSX.Element[] | null = null;
    if (loading) {
        content = <ActivityIndicator color={colors.primary} style={styles.spinner} />;
    } else if (tab === 'contributions') {
        if (queue.length === 0) {
            content = <Text style={styles.empty}>Fila de moderação vazia ✨</Text>;
        } else {
            content = queue.map((spot) => (
                <View key={spot.id} style={styles.card}>
                    <View style={styles.cardHeader}>
                        <Text style={styles.cardTitle} numberOfLines={1}>{spot.name}</Text>
                        <Text style={[styles.status, { color: statusColor(spot.status) }]}>
                            {STATUS_META[spot.status].label}
                        </Text>
                    </View>
                    <Text style={styles.cardMeta}>
                        Confiança {formatScore(spot.trustScore)}/10 · {TYPE_META[spot.parkingType].label} ·{' '}
                        {spot.source}
                    </Text>
                    <View style={styles.cardActions}>
                        <Pressable
                            style={({ pressed }) => [styles.viewButton, pressed && styles.pressed]}
                            onPress={() => router.push(`/parking/${spot.id}`)}
                        >
                            <Ionicons name="eye-outline" size={16} color={colors.primary} />
                            <Text style={styles.viewText}>Ver</Text>
                        </Pressable>
                        <Pressable
                            style={({ pressed }) => [
                                styles.approveButton,
                                busy && styles.disabled,
                                pressed && !busy && styles.pressed,
                            ]}
                            onPress={() => setPendingAction({ kind: 'spot', id: spot.id, action: 'APPROVE' })}
                            disabled={busy}
                        >
                            <Text style={styles.approveText}>Aprovar</Text>
                        </Pressable>
                        <Pressable
                            style={({ pressed }) => [
                                styles.rejectButton,
                                busy && styles.disabled,
                                pressed && !busy && styles.pressed,
                            ]}
                            onPress={() => setPendingAction({ kind: 'spot', id: spot.id, action: 'REJECT' })}
                            disabled={busy}
                        >
                            <Text style={styles.rejectText}>Rejeitar</Text>
                        </Pressable>
                    </View>
                    {spot.contributorId && (
                        <Pressable
                            style={({ pressed }) => [styles.banRow, pressed && styles.pressed]}
                            onPress={() => confirmBan(spot.contributorId!)}
                            disabled={busy}
                            accessibilityRole="button"
                            accessibilityLabel="Suspender o autor desta contribuição"
                        >
                            <Ionicons name="hand-left-outline" size={14} color={colors.danger} />
                            <Text style={styles.banText}>Suspender autor</Text>
                        </Pressable>
                    )}
                </View>
            ));
        }
    } else if (suggestions.length === 0) {
        content = <Text style={styles.empty}>Sem sugestões pendentes ✨</Text>;
    } else {
        content = suggestions.map((suggestion) => {
            const summary = summarizeSuggestion(suggestion.data as Record<string, unknown>);
            return (
                <View key={suggestion.id} style={styles.card}>
                    <View style={styles.cardHeader}>
                        <Text style={styles.cardTitle} numberOfLines={1}>Sugestão #{suggestion.id.slice(0, 8)}</Text>
                        <Text style={styles.cardMeta}>de {suggestion.suggestedById.slice(0, 8)}</Text>
                    </View>
                    {summary.map((line) => (
                        <Text key={line} style={styles.summaryLine}>• {line}</Text>
                    ))}
                    {suggestion.reason ? (
                        <Text style={styles.reasonText}>Motivo: {suggestion.reason}</Text>
                    ) : null}
                    <View style={styles.cardActions}>
                        <Pressable
                            style={({ pressed }) => [styles.viewButton, pressed && styles.pressed]}
                            onPress={() => router.push(`/parking/${suggestion.parkingSpotId}`)}
                        >
                            <Ionicons name="eye-outline" size={16} color={colors.primary} />
                            <Text style={styles.viewText}>Ver parque</Text>
                        </Pressable>
                        <Pressable
                            style={({ pressed }) => [
                                styles.approveButton,
                                busy && styles.disabled,
                                pressed && !busy && styles.pressed,
                            ]}
                            onPress={() => setPendingAction({ kind: 'suggestion', id: suggestion.id, action: 'APPROVE' })}
                            disabled={busy}
                        >
                            <Text style={styles.approveText}>Aceitar</Text>
                        </Pressable>
                        <Pressable
                            style={({ pressed }) => [
                                styles.rejectButton,
                                busy && styles.disabled,
                                pressed && !busy && styles.pressed,
                            ]}
                            onPress={() => setPendingAction({ kind: 'suggestion', id: suggestion.id, action: 'REJECT' })}
                            disabled={busy}
                        >
                            <Text style={styles.rejectText}>Recusar</Text>
                        </Pressable>
                    </View>
                </View>
            );
        });
    }

    return (
        <View style={styles.container}>
            <View style={styles.headingRow}>
                <Text style={styles.heading}>Moderação</Text>
                <Text style={styles.headingCount}>{queue.length + suggestions.length} por decidir</Text>
            </View>
            <View style={[styles.providerCard, softShadow(colors.shadow, 'card')]}>
                <View style={styles.providerCopy}>
                    <Text style={styles.providerTitle}>Motor do mapa</Text>
                    <Text style={styles.providerHint}>Escolhe o mapa neste dispositivo. OSM funciona sempre; Mapbox requer development build e token.</Text>
                </View>
                <Switch
                    value={mapProvider === 'mapbox'}
                    onValueChange={changeMapProvider}
                    disabled={user?.role !== 'ADMIN'}
                    trackColor={{ false: colors.muted, true: colors.primary + '99' }}
                    thumbColor={mapProvider === 'mapbox' ? colors.primary : colors.textMuted}
                    accessibilityLabel="Alternar entre OpenStreetMap e Mapbox"
                />
            </View>
            <View style={styles.tabs}>
                <Chip label={`Contribuições (${queue.length})`} selected={tab === 'contributions'} onPress={() => setTab('contributions')} />
                <Chip label={`Sugestões (${suggestions.length})`} selected={tab === 'suggestions'} onPress={() => setTab('suggestions')} />
            </View>

            <ScrollView style={styles.container} contentContainerStyle={styles.content}>
                {content}
                {/* Modal de decisão */}
                <Modal visible={pendingAction !== null} transparent animationType="slide">
                    <View style={styles.modalBackdrop}>
                        <View style={styles.modalCard}>
                            <Text style={styles.modalTitle}>
                                {pendingAction?.action === 'APPROVE' ? 'Aprovar' : 'Rejeitar'}{' '}
                                {pendingAction?.kind === 'spot' ? 'contribuição' : 'sugestão'}
                            </Text>
                            <Text style={styles.modalHint}>
                                {pendingAction?.action === 'APPROVE'
                                    ? 'Motivo (opcional):'
                                    : 'Motivo (recomendado, o autor recebe-o na notificação):'}
                            </Text>
                            <TextInput
                                style={styles.modalInput}
                                value={reason}
                                onChangeText={setReason}
                                placeholder="Ex.: verificado no local"
                                placeholderTextColor={colors.textMuted}
                                maxLength={500}
                                multiline
                            />
                            <View style={styles.modalActions}>
                                <Pressable
                                    style={({ pressed }) => [styles.modalCancel, pressed && styles.pressed]}
                                    onPress={() => { setPendingAction(null); setReason(''); }}
                                >
                                    <Text style={styles.modalCancelText}>Cancelar</Text>
                                </Pressable>
                                <Pressable
                                    style={({ pressed }) => [
                                        pendingAction?.action === 'APPROVE' ? styles.modalApprove : styles.modalReject,
                                        busy && styles.disabled,
                                        pressed && !busy && styles.pressed,
                                    ]}
                                    onPress={decide}
                                    disabled={busy}
                                >
                                    <Text style={styles.modalApproveText}>
                                        {pendingAction?.action === 'APPROVE' ? 'Confirmar aprovação' : 'Confirmar rejeição'}
                                    </Text>
                                </Pressable>
                            </View>
                        </View>
                    </View>
                </Modal>
            </ScrollView>
        </View>
    );
}

const createStyles = (colors: ThemeColors) =>
    StyleSheet.create({
        container: {
            flex: 1,
            backgroundColor: colors.background,
        },
        headingRow: {
            flexDirection: 'row',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
            paddingHorizontal: 20,
            paddingTop: 10,
        },
        heading: {
            fontFamily: FONTS.condensed,
            fontSize: 32,
            lineHeight: 34,
            color: colors.text,
        },
        headingCount: {
            fontFamily: FONTS.regular,
            fontSize: 12,
            color: colors.textMuted,
            marginBottom: 5,
        },
        providerCard: {
            marginHorizontal: 20,
            marginTop: 12,
            padding: 14,
            borderRadius: 22,
            backgroundColor: colors.card,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 12,
        },
        providerCopy: {
            flex: 1,
            gap: 4,
        },
        providerTitle: {
            color: colors.text,
            fontFamily: FONTS.semibold,
            fontSize: 14,
        },
        providerHint: {
            color: colors.textMuted,
            fontFamily: FONTS.regular,
            fontSize: 11,
            lineHeight: 16,
        },
        tabs: {
            flexDirection: 'row',
            flexWrap: 'wrap',
            gap: 8,
            paddingHorizontal: 20,
            paddingTop: 14,
        },
        content: {
            paddingHorizontal: 20,
            paddingTop: 12,
            gap: 10,
            paddingBottom: 40,
        },
        spinner: {
            marginTop: 40,
        },
        empty: {
            textAlign: 'center',
            color: colors.textMuted,
            marginTop: 40,
            fontFamily: FONTS.medium,
            fontSize: 13,
        },
        card: {
            backgroundColor: colors.card,
            borderRadius: 22,
            padding: 16,
            gap: 8,
            ...softShadow(colors.shadow, 'card'),
        },
        cardHeader: {
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
        },
        cardTitle: {
            flex: 1,
            fontFamily: FONTS.bold,
            fontSize: 15,
            color: colors.text,
        },
        cardMeta: {
            fontFamily: FONTS.regular,
            fontSize: 12,
            color: colors.textMuted,
        },
        status: {
            fontFamily: FONTS.semibold,
            fontSize: 12,
        },
        summaryLine: {
            fontFamily: FONTS.regular,
            fontSize: 13,
            color: colors.text,
        },
        reasonText: {
            fontFamily: FONTS.regular,
            fontSize: 12,
            color: colors.textMuted,
            fontStyle: 'italic',
        },
        cardActions: {
            flexDirection: 'row',
            gap: 8,
            marginTop: 4,
        },
        viewButton: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: 4,
            paddingHorizontal: 12,
            paddingVertical: 8,
            borderRadius: 999,
            backgroundColor: colors.surfaceMuted,
        },
        viewText: {
            color: colors.primary,
            fontFamily: FONTS.semibold,
            fontSize: 12,
        },
        approveButton: {
            flex: 1,
            alignItems: 'center',
            justifyContent: 'center',
            paddingVertical: 8,
            borderRadius: 999,
            backgroundColor: colors.successSoft,
        },
        approveText: {
            color: colors.success,
            fontFamily: FONTS.semibold,
            fontSize: 12,
        },
        rejectButton: {
            flex: 1,
            alignItems: 'center',
            justifyContent: 'center',
            paddingVertical: 8,
            borderRadius: 999,
            backgroundColor: colors.dangerSoft,
        },
        rejectText: {
            color: colors.danger,
            fontFamily: FONTS.semibold,
            fontSize: 12,
        },
        banRow: {
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 5,
            paddingVertical: 4,
        },
        banText: {
            color: colors.danger,
            fontFamily: FONTS.medium,
            fontSize: 12,
            textDecorationLine: 'underline',
        },
        modalBackdrop: {
            flex: 1,
            backgroundColor: 'rgba(0,0,0,0.4)',
            justifyContent: 'flex-end',
        },
        modalCard: {
            backgroundColor: colors.background,
            borderTopLeftRadius: 32,
            borderTopRightRadius: 32,
            padding: 20,
            gap: 12,
            paddingBottom: 32,
        },
        modalTitle: {
            fontFamily: FONTS.bold,
            fontSize: 18,
            color: colors.text,
        },
        modalHint: {
            fontFamily: FONTS.regular,
            fontSize: 13,
            color: colors.textMuted,
        },
        modalInput: {
            borderRadius: 16,
            paddingHorizontal: 14,
            paddingVertical: 12,
            minHeight: 80,
            textAlignVertical: 'top',
            color: colors.text,
            backgroundColor: colors.card,
            fontFamily: FONTS.regular,
            fontSize: 14,
        },
        modalActions: {
            flexDirection: 'row',
            justifyContent: 'flex-end',
            gap: 10,
        },
        modalCancel: {
            paddingVertical: 12,
            paddingHorizontal: 16,
            borderRadius: 16,
            backgroundColor: colors.card,
        },
        modalCancelText: {
            color: colors.textMuted,
            fontFamily: FONTS.semibold,
        },
        modalApprove: {
            backgroundColor: colors.success,
            paddingVertical: 12,
            paddingHorizontal: 20,
            borderRadius: 16,
        },
        modalApproveText: {
            color: colors.white,
            fontFamily: FONTS.bold,
        },
        modalReject: {
            backgroundColor: colors.danger,
            paddingVertical: 12,
            paddingHorizontal: 20,
            borderRadius: 16,
        },
        modalRejectText: {
            color: colors.white,
            fontFamily: FONTS.bold,
        },
        disabled: {
            opacity: 0.5,
        },
        pressed: {
            opacity: 0.85,
            transform: [{ scale: 0.99 }],
        },
    });
