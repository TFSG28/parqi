import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Linking,
    Modal,
    Pressable,
    RefreshControl,
    ScrollView,
    Share,
    StyleSheet,
    Text,
    TextInput,
    View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppMap } from '../../src/components/AppMap';
import { BrandTile } from '../../src/components/BrandTile';
import { ScoreBadge } from '../../src/components/ScoreBadge';
import { StatusBadge } from '../../src/components/StatusBadge';
import { TrustBar } from '../../src/components/TrustBar';
import { useAuth } from '../../src/context/AuthContext';
import { useFavorites } from '../../src/context/FavoritesContext';
import { useTheme } from '../../src/context/ThemeContext';
import { ApiError, parkingApi } from '../../src/lib/api';
import { CAPACITY_LABELS, directionsUrl, formatDate, formatScore } from '../../src/lib/geo';
import { freshnessLabel, isStale, readCachedSpot, trustMessage, writeSpotToCache } from '../../src/lib/parking';
import { AMENITY_DESIGN, FONTS, PALETTE, softShadow, SOURCE_LABELS, themedText, trustColor, TYPE_DESIGN } from '../../src/theme/design';
import type { ThemeColors } from '../../src/theme/colors';
import type { ParkingSpot } from '../../src/types/parking';

function priceLabel(isFree: boolean | null): string {
    if (isFree === true) return 'Gratuito';
    if (isFree === false) return 'Pago';
    return '—';
}

/** Leaflet usa pares [lat, lng]; o GeoJSON vem [lng, lat]. */
function polygonRingOf(spot: ParkingSpot): [number, number][] {
    if (spot.geometry?.type !== 'Polygon') return [];
    return spot.geometry.coordinates[0].map((c) => [c[1], c[0]] as [number, number]);
}

function linePointsOf(spot: ParkingSpot): [number, number][] {
    if (spot.geometry?.type !== 'LineString') return [];
    return spot.geometry.coordinates.map((c) => [c[1], c[0]] as [number, number]);
}

interface VoteButtonProps {
    dir: 'up' | 'down';
    voted: 'up' | 'down' | null;
    voting: boolean;
    onPress: () => void;
    styles: ReturnType<typeof createStyles>;
    mutedColor: string;
}

function VoteButton({ dir, voted, voting, onPress, styles, mutedColor }: Readonly<VoteButtonProps>) {
    const { resolvedScheme } = useTheme();
    const isUp = dir === 'up';
    const active = voted === dir;
    const activeColor = themedText(isUp ? PALETTE.emerald : PALETTE.red, resolvedScheme);
    const activeStyle = isUp ? styles.voteBtnUp : styles.voteBtnDown;
    return (
        <Pressable
            style={({ pressed }) => [
                styles.voteBtn,
                active && activeStyle,
                voting && styles.disabled,
                pressed && styles.votePressed,
            ]}
            onPress={onPress}
            disabled={voting}
            accessibilityRole="button"
            accessibilityLabel={isUp ? 'Confirmar estacionamento' : 'Reportar estacionamento'}
        >
            <Ionicons
                name={isUp ? 'thumbs-up' : 'thumbs-down'}
                size={17}
                color={active ? activeColor : mutedColor}
            />
            <Text style={[styles.voteText, active && { color: activeColor }]}>
                {isUp ? 'Confirmar' : 'Reportar'}
            </Text>
        </Pressable>
    );
}

export default function ParkingDetailScreen() {
    const { id } = useLocalSearchParams<{ id: string }>();
    const insets = useSafeAreaInsets();
    const { user } = useAuth();
    const { isFavorite, toggleFavorite, refreshFavorite } = useFavorites();
    const { colors } = useTheme();
    const styles = useMemo(() => createStyles(colors, insets.bottom), [colors, insets.bottom]);

    const [spot, setSpot] = useState<ParkingSpot | null>(null);
    const spotRef = useRef<ParkingSpot | null>(null);
    const [loading, setLoading] = useState(true);
    const [notFound, setNotFound] = useState(false);
    const [voting, setVoting] = useState(false);
    const [voted, setVoted] = useState<'up' | 'down' | null>(null);
    const [refreshing, setRefreshing] = useState(false);
    const [offlineSnapshot, setOfflineSnapshot] = useState(false);
    const [reasonModal, setReasonModal] = useState(false);
    const [reason, setReason] = useState('');

    const load = useCallback(async (opts?: { refresh?: boolean }) => {
        if (!id) return;
        if (opts?.refresh) {
            setRefreshing(true);
        } else {
            setLoading(true);
        }
        try {
            const fresh = await parkingApi.get(id);
            spotRef.current = fresh;
            setSpot(fresh);
            setOfflineSnapshot(false);
            setVoted(fresh.myVote ?? null);
            refreshFavorite(fresh);
            await writeSpotToCache(fresh);
            setNotFound(false);
        } catch (error) {
            if (error instanceof ApiError && error.status === 404) {
                setNotFound(true);
            } else if (!spotRef.current) {
                const cached = await readCachedSpot(id);
                if (cached) {
                    spotRef.current = cached;
                    setSpot(cached);
                    setVoted(cached.myVote ?? null);
                    setOfflineSnapshot(true);
                    refreshFavorite(cached);
                } else {
                    Alert.alert('Erro', opts?.refresh ? 'Não foi possível atualizar.' : 'Não foi possível carregar o estacionamento.');
                }
            } else if (opts?.refresh) {
                Alert.alert('Sem ligação', 'A informação em ecrã continua disponível, mas pode estar desatualizada.');
            }
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [id, refreshFavorite]);

    useEffect(() => {
        load();
    }, [load]);

    const requireAuth = (): boolean => {
        if (!user) {
            router.push('/login');
            return false;
        }
        return true;
    };

    const doVote = async (value: 1 | -1, voteReason?: string) => {
        if (!spot) return;
        setVoting(true);
        try {
            const updated = await parkingApi.vote(spot.id, value, voteReason);
            spotRef.current = updated;
            setSpot(updated);
            await writeSpotToCache(updated);
            setVoted(value === 1 ? 'up' : 'down');
            Haptics.selectionAsync().catch(() => {});
        } catch (error) {
            Alert.alert('Erro', error instanceof ApiError ? error.message : 'Não foi possível votar.');
        } finally {
            setVoting(false);
            setReasonModal(false);
            setReason('');
        }
    };

    const doUnvote = async () => {
        if (!spot) return;
        setVoting(true);
        try {
            const updated = await parkingApi.unvote(spot.id);
            spotRef.current = updated;
            setSpot(updated);
            await writeSpotToCache(updated);
            setVoted(null);
            Haptics.selectionAsync().catch(() => {});
        } catch (error) {
            Alert.alert('Erro', error instanceof ApiError ? error.message : 'Não foi possível anular o voto.');
        } finally {
            setVoting(false);
        }
    };

    const handleVote = (value: 1 | -1) => {
        if (!requireAuth()) return;
        // Tocar no voto ativo anula-o
        if ((voted === 'up' && value === 1) || (voted === 'down' && value === -1)) {
            doUnvote();
            return;
        }
        if (value === -1) {
            setReasonModal(true);
            return;
        }
        doVote(1);
    };

    const openRoute = () => {
        if (spot?.latitude !== null && spot?.longitude !== null) {
            Linking.openURL(directionsUrl(spot!.latitude!, spot!.longitude!)).catch(() =>
                Alert.alert('Erro', 'Não foi possível abrir o Google Maps.')
            );
        }
    };

    const shareSpot = () => {
        if (!spot) return;
        Share.share({
            message: `${spot.name} no Parqi: ${directionsUrl(spot.latitude ?? 0, spot.longitude ?? 0)}`,
        }).catch(() => {});
    };

    const openSuggest = () => {
        if (!requireAuth()) return;
        router.push(`/suggest/${spot!.id}`);
    };

    if (loading) {
        return (
            <View style={styles.center}>
                <Stack.Screen options={{ headerShown: false }} />
                <ActivityIndicator size="large" color={colors.primary} />
            </View>
        );
    }

    if (notFound || !spot) {
        return (
            <View style={styles.center}>
                <Stack.Screen options={{ headerShown: false }} />
                <View style={styles.emptyIcon}>
                    <Ionicons name="car-outline" size={30} color={colors.primary} />
                </View>
                <Text style={styles.emptyTitle}>Estacionamento não encontrado</Text>
                <Pressable
                    style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
                    onPress={() => router.back()}
                >
                    <Text style={styles.primaryButtonText}>Voltar</Text>
                </Pressable>
            </View>
        );
    }

    const isOwner = user?.id === spot.contributorId;
    const scoreColor = trustColor(spot.trustScore, colors.primary);
    const amenities = AMENITY_DESIGN.filter((a) => spot[a.key] === true);
    const polygonRing = polygonRingOf(spot);
    const linePoints = linePointsOf(spot);
    const mapCenter = {
        latitude: spot.latitude ?? 41.4426,
        longitude: spot.longitude ?? -8.2914,
    };

    const keyFacts: { label: string; value: string; highlight?: boolean }[] = [
        { label: 'Tipo', value: TYPE_DESIGN[spot.parkingType].label },
        { label: 'Capacidade', value: spot.capacityRange ? CAPACITY_LABELS[spot.capacityRange] : '—' },
        { label: 'Tarifa', value: priceLabel(spot.isFree), highlight: spot.isFree === true },
        { label: 'Adicionado', value: formatDate(spot.createdAt) },
    ];

    return (
        <View style={styles.container}>
            <Stack.Screen options={{ headerShown: false }} />
            <ScrollView
                style={styles.scroll}
                contentContainerStyle={styles.scrollContent}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={() => load({ refresh: true })}
                        tintColor={colors.primary}
                    />
                }
            >
                <View style={styles.hero}>
                    <AppMap
                        center={mapCenter}
                        zoom={16}
                        polygon={polygonRing}
                        polyline={linePoints}
                        brandColor={colors.primary}
                        accentColor={colors.accent}
                        markers={
                            spot.latitude !== null && spot.longitude !== null
                                ? [{
                                    id: spot.id,
                                    latitude: spot.latitude,
                                    longitude: spot.longitude,
                                    color: colors.primary,
                                    textColor: colors.onPrimary,
                                }]
                                : []
                        }
                        style={styles.mapHero}
                    />
                    <View style={[styles.heroControls, { top: insets.top + 10 }]}>
                        <Pressable
                            style={({ pressed }) => [
                                styles.heroButton,
                                softShadow(colors.shadow, 'raised'),
                                pressed && styles.pressed,
                            ]}
                            onPress={() => router.back()}
                            accessibilityRole="button"
                            accessibilityLabel="Voltar"
                            hitSlop={8}
                        >
                            <Ionicons name="arrow-back" size={20} color={colors.text} />
                        </Pressable>
                        <View style={styles.heroControlsRight}>
                            <Pressable
                                style={({ pressed }) => [
                                    styles.heroButton,
                                    softShadow(colors.shadow, 'raised'),
                                    pressed && styles.pressed,
                                ]}
                                onPress={shareSpot}
                                accessibilityRole="button"
                                accessibilityLabel="Partilhar estacionamento"
                                hitSlop={8}
                            >
                                <Ionicons name="share-outline" size={19} color={colors.text} />
                            </Pressable>
                            <Pressable
                                style={({ pressed }) => [
                                    styles.heroButton,
                                    softShadow(colors.shadow, 'raised'),
                                    pressed && styles.pressed,
                                ]}
                                onPress={() => {
                                    Haptics.selectionAsync().catch(() => {});
                                    toggleFavorite(spot);
                                }}
                                accessibilityRole="button"
                                accessibilityLabel={isFavorite(spot.id) ? 'Remover dos favoritos' : 'Adicionar aos favoritos'}
                                hitSlop={8}
                            >
                                <Ionicons
                                    name={isFavorite(spot.id) ? 'heart' : 'heart-outline'}
                                    size={19}
                                    color={isFavorite(spot.id) ? colors.accent : colors.text}
                                />
                            </Pressable>
                        </View>
                    </View>
                </View>

                <View style={[styles.sheet, softShadow(colors.shadow, 'sheet')]}>
                    <View style={styles.grabber} />

                    {offlineSnapshot && (
                        <View style={styles.offlineBanner} accessibilityRole="alert">
                            <Ionicons name="cloud-offline-outline" size={15} color={colors.warning} />
                            <Text style={styles.offlineBannerText}>Sem ligação. Esta informação pode estar desatualizada.</Text>
                        </View>
                    )}

                    <View style={styles.identity}>
                        <BrandTile size={54} />
                        <View style={styles.identityCopy}>
                            <StatusBadge status={spot.status} />
                            <Text style={styles.name}>{spot.name}</Text>
                            {spot.description ? (
                                <Text style={styles.address} numberOfLines={2}>{spot.description}</Text>
                            ) : null}
                        </View>
                        <View style={styles.scoreWrap}>
                            <ScoreBadge score={spot.trustScore} large />
                            <Text style={styles.scoreLabel}>CONFIANÇA</Text>
                        </View>
                    </View>

                    <View style={styles.trustCard}>
                        <View style={styles.trustHeader}>
                            <Text style={styles.sectionLabel}>Confiança da comunidade</Text>
                            <Text style={[styles.trustValue, { color: scoreColor }]}>
                                {formatScore(spot.trustScore)}
                                <Text style={styles.trustMax}>/10</Text>
                            </Text>
                        </View>
                        <TrustBar trustScore={spot.trustScore} />
                        <Text style={styles.trustCaption}>{trustMessage(spot)}</Text>
                        <View style={styles.freshnessRow}>
                            <Ionicons
                                name={isStale(spot.updatedAt) ? 'time-outline' : 'checkmark-circle-outline'}
                                size={14}
                                color={isStale(spot.updatedAt) ? colors.warning : colors.success}
                            />
                            <Text style={styles.freshnessText}>{freshnessLabel(spot.updatedAt)}</Text>
                        </View>
                    </View>

                    <View style={styles.actions}>
                        <Pressable
                            style={({ pressed }) => [
                                styles.routeBtn,
                                softShadow(colors.accent, 'raised'),
                                pressed && styles.pressed,
                            ]}
                            onPress={openRoute}
                            accessibilityRole="button"
                            accessibilityLabel={`Abrir rota para ${spot.name}`}
                        >
                            <Ionicons name="navigate" size={18} color={colors.onAccent} />
                            <Text style={styles.routeText}>Rota</Text>
                        </Pressable>
                        <Pressable
                            style={({ pressed }) => [styles.saveBtn, pressed && styles.pressed]}
                            onPress={() => {
                                Haptics.selectionAsync().catch(() => {});
                                toggleFavorite(spot);
                            }}
                            accessibilityRole="button"
                            accessibilityLabel={isFavorite(spot.id) ? 'Remover dos favoritos' : 'Guardar nos favoritos'}
                        >
                            <Ionicons
                                name={isFavorite(spot.id) ? 'heart' : 'heart-outline'}
                                size={18}
                                color={colors.primary}
                            />
                            <Text style={styles.saveText}>
                                {isFavorite(spot.id) ? 'Guardado' : 'Guardar'}
                            </Text>
                        </Pressable>
                    </View>

                    <View style={styles.factsGrid}>
                        {keyFacts.map(({ label, value, highlight }) => (
                            <View key={label} style={styles.factCell}>
                                <Text style={styles.factLabel}>{label}</Text>
                                <Text style={[styles.factValue, highlight && { color: colors.success }]}>
                                    {value}
                                </Text>
                            </View>
                        ))}
                    </View>

                    {amenities.length > 0 && (
                        <View style={styles.section}>
                            <Text style={styles.sectionLabel}>Comodidades</Text>
                            <View style={styles.amenityGrid}>
                                {amenities.map((a) => (
                                    <View key={a.key} style={styles.amenityCell}>
                                        <Ionicons name={a.icon} size={15} color={colors.primary} />
                                        <Text style={styles.amenityText}>{a.label}</Text>
                                    </View>
                                ))}
                            </View>
                        </View>
                    )}

                    <View style={styles.section}>
                        <Text style={styles.sectionLabel}>Votos da comunidade</Text>
                        {isOwner ? (
                            <Text style={styles.ownerVoteHint}>
                                Este estacionamento é teu. A comunidade decide.
                            </Text>
                        ) : (
                            <>
                                <View style={styles.voteRow}>
                                    <VoteButton
                                        dir="up"
                                        voted={voted}
                                        voting={voting}
                                        onPress={() => handleVote(1)}
                                        styles={styles}
                                        mutedColor={colors.textMuted}
                                    />
                                    <VoteButton
                                        dir="down"
                                        voted={voted}
                                        voting={voting}
                                        onPress={() => handleVote(-1)}
                                        styles={styles}
                                        mutedColor={colors.textMuted}
                                    />
                                </View>
                                {voted && (
                                    <Text style={styles.undoHint}>Toca no teu voto para o anular.</Text>
                                )}
                                {!user && (
                                    <Text style={styles.authHint}>Inicia sessão para votar.</Text>
                                )}
                            </>
                        )}
                    </View>

                    <View style={styles.section}>
                        <Text style={styles.sectionLabel}>Localização</Text>
                        <View style={styles.locationCard}>
                            <View style={styles.locationRow}>
                                <Ionicons name="location-outline" size={16} color={colors.textMuted} />
                                <Text style={styles.coords}>
                                    {spot.latitude !== null && spot.longitude !== null
                                        ? `${spot.latitude.toFixed(5)}°N, ${Math.abs(spot.longitude).toFixed(5)}°O`
                                        : 'Coordenadas não disponíveis'}
                                </Text>
                            </View>
                            <Text style={styles.submittedBy}>
                                Fonte: {SOURCE_LABELS[spot.source] ?? 'Desconhecida'}
                            </Text>
                            <Text style={styles.availabilityNote}>
                                Disponibilidade atual: não disponível
                            </Text>
                        </View>
                    </View>

                    <Pressable
                        style={({ pressed }) => [styles.suggestBtn, pressed && styles.pressed]}
                        onPress={openSuggest}
                    >
                        <Ionicons
                            name={isOwner ? 'create-outline' : 'git-compare-outline'}
                            size={17}
                            color={colors.primary}
                        />
                        <Text style={styles.suggestText}>
                            {isOwner ? 'Editar este estacionamento' : 'Sugerir alteração ou informação'}
                        </Text>
                        <Ionicons name="chevron-forward" size={15} color={colors.primary} />
                    </Pressable>
                </View>
            </ScrollView>

            {/* Modal motivo do voto negativo */}
            <Modal visible={reasonModal} transparent animationType="slide">
                <View style={styles.modalBackdrop}>
                    <View style={[styles.modalCard, { paddingBottom: insets.bottom + 20 }]}>
                        <View style={styles.grabber} />
                        <Text style={styles.modalTitle}>Porque é que este estacionamento está errado?</Text>
                        <TextInput
                            style={styles.modalInput}
                            value={reason}
                            onChangeText={setReason}
                            placeholder="Ex.: já não existe, é privado…"
                            placeholderTextColor={colors.textMuted}
                            maxLength={200}
                            multiline
                        />
                        <View style={styles.modalActions}>
                            <Pressable
                                style={({ pressed }) => [styles.modalCancel, pressed && styles.pressed]}
                                onPress={() => setReasonModal(false)}
                            >
                                <Text style={styles.modalCancelText}>Cancelar</Text>
                            </Pressable>
                            <Pressable
                                style={[styles.primaryButton, !reason.trim() && styles.disabled]}
                                disabled={!reason.trim() || voting}
                                onPress={() => doVote(-1, reason.trim())}
                            >
                                <Text style={styles.primaryButtonText}>Enviar</Text>
                            </Pressable>
                        </View>
                    </View>
                </View>
            </Modal>
        </View>
    );
}

const createStyles = (colors: ThemeColors, bottomInset: number) => StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: colors.background,
    },
    scroll: {
        flex: 1,
    },
    scrollContent: {
        paddingBottom: Math.max(bottomInset, 16) + 12,
    },
    center: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 16,
        padding: 24,
        backgroundColor: colors.background,
    },
    emptyIcon: {
        width: 68,
        height: 68,
        borderRadius: 24,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.primarySoft,
    },
    emptyTitle: {
        fontFamily: FONTS.bold,
        fontSize: 17,
        color: colors.text,
        textAlign: 'center',
    },
    hero: {
        height: 320,
        backgroundColor: colors.surfaceMuted,
    },
    mapHero: {
        flex: 1,
    },
    heroControls: {
        position: 'absolute',
        left: 16,
        right: 16,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    heroControlsRight: {
        flexDirection: 'row',
        gap: 10,
    },
    heroButton: {
        width: 44,
        height: 44,
        borderRadius: 22,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.card,
    },
    sheet: {
        marginTop: -30,
        borderTopLeftRadius: 32,
        borderTopRightRadius: 32,
        backgroundColor: colors.background,
        paddingHorizontal: 16,
        paddingTop: 8,
        paddingBottom: 24,
    },
    grabber: {
        alignSelf: 'center',
        width: 38,
        height: 4,
        borderRadius: 2,
        backgroundColor: colors.muted,
        marginBottom: 14,
    },
    offlineBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderRadius: 16,
        backgroundColor: colors.warningSoft,
        marginBottom: 12,
    },
    offlineBannerText: {
        flex: 1,
        fontFamily: FONTS.medium,
        fontSize: 12,
        color: colors.text,
    },
    identity: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 12,
    },
    identityCopy: {
        flex: 1,
        minWidth: 0,
        gap: 6,
    },
    name: {
        fontFamily: FONTS.condensed,
        fontSize: 32,
        lineHeight: 34,
        color: colors.text,
    },
    address: {
        fontFamily: FONTS.regular,
        fontSize: 13,
        lineHeight: 18,
        color: colors.textMuted,
    },
    scoreWrap: {
        alignItems: 'center',
        gap: 4,
    },
    scoreLabel: {
        fontFamily: FONTS.semibold,
        fontSize: 9,
        letterSpacing: 1,
        color: colors.textMuted,
    },
    trustCard: {
        marginTop: 16,
        padding: 14,
        borderRadius: 22,
        backgroundColor: colors.card,
    },
    trustHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 8,
    },
    trustValue: {
        fontFamily: FONTS.extraBold,
        fontSize: 22,
        fontVariant: ['tabular-nums'],
    },
    trustMax: {
        fontFamily: FONTS.medium,
        fontSize: 13,
        color: colors.textMuted,
    },
    trustCaption: {
        marginTop: 8,
        fontFamily: FONTS.regular,
        fontSize: 12,
        color: colors.textMuted,
    },
    freshnessRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginTop: 8,
    },
    freshnessText: {
        fontFamily: FONTS.regular,
        fontSize: 12,
        color: colors.textMuted,
    },
    actions: {
        flexDirection: 'row',
        gap: 10,
        marginTop: 12,
    },
    routeBtn: {
        flex: 1,
        minHeight: 52,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        borderRadius: 18,
        backgroundColor: colors.accent,
    },
    routeText: {
        fontFamily: FONTS.bold,
        fontSize: 15,
        color: colors.onAccent,
    },
    saveBtn: {
        minHeight: 52,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 7,
        paddingHorizontal: 18,
        borderRadius: 18,
        backgroundColor: colors.card,
    },
    saveText: {
        fontFamily: FONTS.semibold,
        fontSize: 14,
        color: colors.primary,
    },
    factsGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
        marginTop: 16,
    },
    factCell: {
        width: '47%',
        flexGrow: 1,
        padding: 14,
        borderRadius: 20,
        backgroundColor: colors.card,
    },
    factLabel: {
        fontFamily: FONTS.medium,
        fontSize: 11,
        textTransform: 'uppercase',
        letterSpacing: 0.7,
        color: colors.textMuted,
        marginBottom: 4,
    },
    factValue: {
        fontFamily: FONTS.semibold,
        fontSize: 14,
        color: colors.text,
    },
    section: {
        marginTop: 16,
    },
    sectionLabel: {
        fontFamily: FONTS.bold,
        fontSize: 14,
        color: colors.text,
        marginBottom: 10,
    },
    amenityGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    amenityCell: {
        width: '47%',
        flexGrow: 1,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: colors.card,
        borderRadius: 16,
        paddingHorizontal: 12,
        paddingVertical: 11,
    },
    amenityText: {
        fontFamily: FONTS.medium,
        fontSize: 12,
        color: colors.text,
    },
    voteRow: {
        flexDirection: 'row',
        gap: 10,
    },
    voteBtn: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        paddingVertical: 13,
        borderRadius: 18,
        backgroundColor: colors.card,
    },
    voteBtnUp: {
        backgroundColor: colors.successSoft,
    },
    voteBtnDown: {
        backgroundColor: colors.dangerSoft,
    },
    votePressed: {
        opacity: 0.7,
        transform: [{ scale: 0.98 }],
    },
    voteText: {
        fontFamily: FONTS.semibold,
        fontSize: 13,
        color: colors.textMuted,
    },
    authHint: {
        fontFamily: FONTS.regular,
        fontSize: 11,
        color: colors.textMuted,
        marginTop: 10,
        textAlign: 'center',
    },
    undoHint: {
        fontFamily: FONTS.medium,
        fontSize: 11,
        color: colors.primary,
        marginTop: 10,
        textAlign: 'center',
    },
    ownerVoteHint: {
        fontFamily: FONTS.regular,
        fontSize: 12,
        color: colors.textMuted,
        textAlign: 'center',
    },
    locationCard: {
        padding: 14,
        borderRadius: 20,
        backgroundColor: colors.card,
        gap: 4,
    },
    locationRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 7,
    },
    coords: {
        fontFamily: FONTS.medium,
        fontSize: 12,
        color: colors.text,
    },
    submittedBy: {
        fontFamily: FONTS.regular,
        fontSize: 12,
        color: colors.textMuted,
        marginLeft: 23,
    },
    availabilityNote: {
        fontFamily: FONTS.regular,
        fontSize: 12,
        color: colors.textMuted,
        marginLeft: 23,
    },
    suggestBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 9,
        minHeight: 52,
        paddingHorizontal: 16,
        marginTop: 16,
        borderRadius: 18,
        backgroundColor: colors.primarySoft,
    },
    suggestText: {
        flex: 1,
        fontFamily: FONTS.semibold,
        fontSize: 13,
        color: colors.primary,
    },
    primaryButton: {
        minHeight: 50,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 22,
        borderRadius: 16,
        backgroundColor: colors.accent,
    },
    primaryButtonText: {
        fontFamily: FONTS.bold,
        fontSize: 14,
        color: colors.onAccent,
    },
    disabled: {
        opacity: 0.5,
    },
    modalBackdrop: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.5)',
        justifyContent: 'flex-end',
    },
    modalCard: {
        backgroundColor: colors.background,
        borderTopLeftRadius: 32,
        borderTopRightRadius: 32,
        paddingHorizontal: 20,
        paddingTop: 10,
        gap: 12,
    },
    modalTitle: {
        fontFamily: FONTS.bold,
        fontSize: 18,
        lineHeight: 23,
        color: colors.text,
    },
    modalInput: {
        borderRadius: 16,
        paddingHorizontal: 14,
        paddingVertical: 12,
        fontFamily: FONTS.regular,
        fontSize: 15,
        color: colors.text,
        backgroundColor: colors.card,
        minHeight: 84,
        textAlignVertical: 'top',
    },
    modalActions: {
        flexDirection: 'row',
        gap: 10,
        marginTop: 2,
    },
    modalCancel: {
        flex: 1,
        minHeight: 50,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 16,
        backgroundColor: colors.card,
    },
    modalCancelText: {
        fontFamily: FONTS.semibold,
        fontSize: 14,
        color: colors.text,
    },
    pressed: {
        opacity: 0.85,
        transform: [{ scale: 0.99 }],
    },
});
