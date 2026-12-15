import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import * as Location from 'expo-location';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
    ActivityIndicator,
    Linking,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from 'react-native';
import {
    AppMap,
    getDefaultProvider,
    getStoredProvider,
    isMapboxAvailable,
    setStoredProvider,
    type AppMapHandle,
    type MapLayer,
    type MapProvider,
} from '../../src/components/AppMap';
import { BrandPill, BrandTile } from '../../src/components/BrandTile';
import { MapLayerPicker } from '../../src/components/MapLayerPicker';
import { ScoreBadge } from '../../src/components/ScoreBadge';
import { useAuth } from '../../src/context/AuthContext';
import { useFavorites } from '../../src/context/FavoritesContext';
import { useTheme } from '../../src/context/ThemeContext';
import { parkingApi } from '../../src/lib/api';
import { directionsUrl, regionToBbox, type Region } from '../../src/lib/geo';
import { distanceLabel, freshnessLabel, readParkingCache, trustMessage, writeParkingCache } from '../../src/lib/parking';
import { expandBbox, MAP_CONFIG } from '../../src/lib/mapConfig';
import { FONTS, softShadow, TYPE_DESIGN } from '../../src/theme/design';
import type { ThemeColors } from '../../src/theme/colors';
import type { ParkingSpot, ParkingType } from '../../src/types/parking';

const DEFAULT_REGION: Region = {
    latitude: 38.7369,
    longitude: -9.1427,
    latitudeDelta: 0.06,
    longitudeDelta: 0.06,
};

type TypeFilter = 'all' | ParkingType;

const TYPE_FILTERS: { id: TypeFilter; label: string }[] = [
    { id: 'all', label: 'Tudo' },
    { id: 'SURFACE', label: 'Rua' },
    { id: 'UNDERGROUND', label: 'Subterrâneo' },
    { id: 'MULTI_STORY', label: 'Edifício' },
    { id: 'STREET', label: 'Via' },
];

interface LatLng {
    latitude: number;
    longitude: number;
}

export default function MapScreen() {
    const { colors, resolvedScheme } = useTheme();
    const { user } = useAuth();
    const { isFavorite, toggleFavorite } = useFavorites();
    const insets = useSafeAreaInsets();
    const navBottom = 66 + Math.max(insets.bottom, 10) + 12;
    const styles = useMemo(
        () => createStyles(colors, insets.top, navBottom),
        [colors, insets.top, navBottom]
    );
    const mapRef = useRef<AppMapHandle>(null);
    const fetchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const requestController = useRef<AbortController | null>(null);
    const requestId = useRef(0);
    const lastBbox = useRef(regionToBbox(DEFAULT_REGION));
    const lastRequestedBbox = useRef<string | null>(null);

    const [center, setCenter] = useState<LatLng>(DEFAULT_REGION);
    const [mapLayer, setMapLayer] = useState<MapLayer>(resolvedScheme === 'dark' ? 'dark' : 'standard');
    // Provider do mapa: default do .env/dispositivo; admin pode alternar OSM <-> Mapbox.
    const mapboxAvailable = useMemo(() => isMapboxAvailable(), []);
    const [mapProvider, setMapProvider] = useState<MapProvider>(getDefaultProvider());
    useEffect(() => {
        getStoredProvider().then((stored) => {
            if (stored) setMapProvider(stored);
        }).catch(() => { });
    }, []);
    const [userLocation, setUserLocation] = useState<LatLng | null>(null);
    const [followUser, setFollowUser] = useState(true);
    const [spots, setSpots] = useState<ParkingSpot[]>([]);
    const [loading, setLoading] = useState(false);
    const [fetchFailed, setFetchFailed] = useState(false);
    const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
    const [selectedSpot, setSelectedSpot] = useState<ParkingSpot | null>(null);
    const [showingCachedData, setShowingCachedData] = useState(false);
    const [confirming, setConfirming] = useState(false);

    const fetchSpots = useCallback(async (bbox: string) => {
        const id = ++requestId.current;
        const expandedBbox = expandBbox(bbox);
        lastBbox.current = bbox;
        requestController.current?.abort();
        const controller = new AbortController();
        requestController.current = controller;
        setLoading(true);
        try {
            const items = await parkingApi.list(expandedBbox, controller.signal);
            if (id !== requestId.current) return;
            setSpots(items);
            setShowingCachedData(false);
            setFetchFailed(false);
            await writeParkingCache(items);
        } catch (error) {
            if (controller.signal.aborted || id !== requestId.current) return;
            const cached = await readParkingCache();
            if (id !== requestId.current) return;
            if (cached) {
                setSpots(cached.items);
                setShowingCachedData(true);
            }
            setFetchFailed(true);
        } finally {
            if (id === requestId.current) setLoading(false);
        }
    }, []);

    useEffect(() => {
        (async () => {
            try {
                const cached = await readParkingCache();
                if (cached) {
                    setSpots(cached.items);
                    setShowingCachedData(true);
                }
                fetchSpots(regionToBbox(DEFAULT_REGION));
                const permission = await Location.getForegroundPermissionsAsync();
                const status = permission.status === 'granted'
                    ? 'granted'
                    : (await Location.requestForegroundPermissionsAsync()).status;
                if (status !== 'granted') return;

                const last = await Location.getLastKnownPositionAsync();
                if (last) {
                    const quick = { latitude: last.coords.latitude, longitude: last.coords.longitude };
                    setUserLocation(quick);
                    if (followUser) setCenter(quick);
                    fetchSpots(regionToBbox({ ...quick, latitudeDelta: 0.03, longitudeDelta: 0.03 }));
                }

                const current = await Location.getCurrentPositionAsync({});
                const coords = { latitude: current.coords.latitude, longitude: current.coords.longitude };
                setUserLocation(coords);
                if (followUser) setCenter(coords);

                fetchSpots(regionToBbox({ ...coords, latitudeDelta: 0.03, longitudeDelta: 0.03 }));
            } catch {
                // Sem permissão ou localização disponível, mantém Lisboa como centro.
            }
        })();
    }, [fetchSpots, followUser]);

    const filteredSpots = useMemo(
        () => spots.filter((spot) => typeFilter === 'all' || spot.parkingType === typeFilter),
        [spots, typeFilter]
    );

    const markers = useMemo(
        () => filteredSpots
            .filter((spot) => spot.latitude !== null && spot.longitude !== null)
            .map((spot) => ({
                id: spot.id,
                latitude: spot.latitude!,
                longitude: spot.longitude!,
                color: colors.primary,
                textColor: colors.onPrimary,
                status: spot.status,
            })),
        [filteredSpots, colors]
    );

    // Alternância de provider (só admin, só com SDK nativo Mapbox disponível)
    const canToggleProvider = user?.role === 'ADMIN' && mapboxAvailable;
    const toggleMapProvider = useCallback(() => {
        setMapProvider((current) => {
            const next: MapProvider = current === 'mapbox' ? 'osm' : 'mapbox';
            setStoredProvider(next);
            return next;
        });
        Haptics.selectionAsync().catch(() => { });
    }, []);

    const handleBoundsChange = useCallback((bbox: string) => {
        if (bbox === lastRequestedBbox.current) return;
        lastRequestedBbox.current = bbox;
        if (fetchTimer.current) clearTimeout(fetchTimer.current);
        fetchTimer.current = setTimeout(() => fetchSpots(bbox), MAP_CONFIG.requestDebounceMs);
    }, [fetchSpots]);

    useEffect(() => () => {
        if (fetchTimer.current) clearTimeout(fetchTimer.current);
        requestController.current?.abort();
    }, [handleBoundsChange]);

    const recenterOnUser = () => {
        if (!userLocation) return;
        setFollowUser(true);
        setCenter(userLocation);
        mapRef.current?.centerOn(userLocation.latitude, userLocation.longitude, 15);
    };

    const openRoute = () => {
        if (!selectedSpot || selectedSpot.latitude === null || selectedSpot.longitude === null) return;
        Linking.openURL(directionsUrl(selectedSpot.latitude, selectedSpot.longitude)).catch(() => { });
    };

    return (
        <View style={styles.container}>
            <AppMap
                ref={mapRef}
                center={center}
                zoom={14}
                cluster
                markers={markers}
                userLocation={userLocation}
                layer={mapLayer}
                provider={mapProvider}
                brandColor={colors.primary}
                accentColor={colors.accent}
                onMarkerPress={(id) => {
                    const spot = spots.find((item) => item.id === id);
                    if (spot) setSelectedSpot(spot);
                }}
                onMapPress={() => {
                    setSelectedSpot(null);
                    setFollowUser(false);
                }}
                onBoundsChange={handleBoundsChange}
                style={styles.map}
            />

            <View style={[styles.topOverlay, { top: insets.top + 8 }]} pointerEvents="box-none">
                <View style={styles.topRow}>
                    <BrandPill size={44} />
                    <Pressable
                        style={({ pressed }) => [
                            styles.locatePill,
                            softShadow(colors.shadow, 'card'),
                            !userLocation && styles.locatePillDisabled,
                            pressed && styles.pressed,
                        ]}
                        onPress={recenterOnUser}
                        disabled={!userLocation}
                        accessibilityRole="button"
                        accessibilityLabel="Centrar o mapa na minha localização"
                    >
                        <Ionicons name="navigate" size={15} color={colors.primary} />
                        <Text style={styles.locateText}>Perto de mim</Text>
                    </Pressable>
                </View>

                <View style={[styles.searchBar, softShadow(colors.shadow, 'raised')]}>
                    <Pressable
                        style={({ pressed }) => [styles.searchMain, pressed && styles.pressed]}
                        onPress={() => router.push('/inicio')}
                        accessibilityRole="button"
                        accessibilityLabel="Pesquisar estacionamento"
                    >
                        <Ionicons name="search" size={20} color={colors.textMuted} />
                        <Text style={styles.searchLabel} numberOfLines={1}>
                            Onde vais estacionar?
                        </Text>
                    </Pressable>
                    {loading ? (
                        <ActivityIndicator size="small" color={colors.primary} style={styles.searchSpinner} />
                    ) : (
                        <Pressable
                            style={({ pressed }) => [styles.listShortcut, pressed && styles.pressed]}
                            onPress={() => router.push('/inicio')}
                            accessibilityRole="button"
                            accessibilityLabel="Abrir lista de estacionamentos"
                        >
                            <Ionicons name="list" size={18} color={colors.primary} />
                        </Pressable>
                    )}
                </View>

                <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.filters}
                >
                    {TYPE_FILTERS.map(({ id, label }) => {
                        const active = typeFilter === id;
                        return (
                            <Pressable
                                key={id}
                                onPress={() => {
                                    setTypeFilter(id);
                                    setSelectedSpot(null);
                                }}
                                style={({ pressed }) => [
                                    styles.filter,
                                    softShadow(colors.shadow, 'card'),
                                    active && styles.filterActive,
                                    pressed && styles.pressed,
                                ]}
                                accessibilityRole="button"
                                accessibilityState={{ selected: active }}
                            >
                                <Text style={[styles.filterText, active && styles.filterTextActive]}>
                                    {label}
                                </Text>
                            </Pressable>
                        );
                    })}
                </ScrollView>
            </View>

            {selectedSpot && (
                <View
                    style={[
                        styles.previewCard,
                        { bottom: navBottom },
                        softShadow(colors.shadow, 'sheet'),
                    ]}
                >
                    <View style={styles.grabber} />
                    <View style={styles.previewTop}>
                        <BrandTile size={46} />
                        <View style={styles.previewCopy}>
                            <Text style={styles.previewName} numberOfLines={1}>{selectedSpot.name}</Text>
                            <Text style={styles.previewMeta} numberOfLines={1}>
                                {TYPE_DESIGN[selectedSpot.parkingType].label}
                                {selectedSpot.isFree !== null ? ` · ${selectedSpot.isFree ? 'Gratuito' : 'Pago'}` : ''}
                                {' · '}
                                {distanceLabel(selectedSpot, userLocation) ?? 'Distância indisponível'}
                            </Text>
                        </View>
                        <Pressable
                            style={({ pressed }) => [styles.closePreview, pressed && styles.pressed]}
                            onPress={() => setSelectedSpot(null)}
                            accessibilityRole="button"
                            accessibilityLabel="Fechar pré-visualização"
                            hitSlop={8}
                        >
                            <Ionicons name="close" size={18} color={colors.textMuted} />
                        </Pressable>
                    </View>

                    <View style={styles.trustRow}>
                        <ScoreBadge score={selectedSpot.trustScore} />
                        <View style={styles.trustCopy}>
                            <Text style={styles.previewTrust} numberOfLines={1}>{trustMessage(selectedSpot)}</Text>
                            <Text style={styles.previewFreshness} numberOfLines={1}>
                                {freshnessLabel(selectedSpot.updatedAt)}
                            </Text>
                        </View>
                    </View>

                    <View style={styles.previewActions}>
                        <Pressable
                            style={({ pressed }) => [styles.roundAction, pressed && styles.pressed]}
                            onPress={() => {
                                Haptics.selectionAsync().catch(() => { });
                                toggleFavorite(selectedSpot);
                            }}
                            accessibilityRole="button"
                            accessibilityLabel={isFavorite(selectedSpot.id) ? 'Remover dos favoritos' : 'Adicionar aos favoritos'}
                        >
                            <Ionicons
                                name={isFavorite(selectedSpot.id) ? 'heart' : 'heart-outline'}
                                size={19}
                                color={isFavorite(selectedSpot.id) ? colors.accent : colors.textMuted}
                            />
                        </Pressable>
                        <Pressable
                            style={({ pressed }) => [styles.roundAction, pressed && styles.pressed]}
                            onPress={openRoute}
                            disabled={selectedSpot.latitude === null || selectedSpot.longitude === null}
                            accessibilityRole="button"
                            accessibilityLabel={`Abrir rota para ${selectedSpot.name}`}
                        >
                            <Ionicons name="navigate-outline" size={19} color={colors.primary} />
                        </Pressable>
                        <Pressable
                            style={({ pressed }) => [
                                styles.confirmButton,
                                confirming && styles.disabled,
                                pressed && !confirming && styles.pressed,
                            ]}
                            disabled={confirming}
                            onPress={async () => {
                                if (!user) {
                                    router.push('/login');
                                    return;
                                }
                                setConfirming(true);
                                try {
                                    const updated = await parkingApi.vote(selectedSpot.id, 1);
                                    setSelectedSpot(updated);
                                    setSpots((current) => current.map((spot) => spot.id === updated.id ? updated : spot));
                                    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => { });
                                } catch {
                                    router.push(`/parking/${selectedSpot.id}`);
                                } finally {
                                    setConfirming(false);
                                }
                            }}
                            accessibilityRole="button"
                            accessibilityLabel={`Confirmar informação de ${selectedSpot.name}`}
                        >
                            <Ionicons name="checkmark" size={15} color={colors.primary} />
                            <Text style={styles.confirmButtonText}>{confirming ? 'A confirmar…' : 'Confirmar'}</Text>
                        </Pressable>
                        <Pressable
                            style={({ pressed }) => [
                                styles.detailsButton,
                                softShadow(colors.accent, 'raised'),
                                pressed && styles.pressed,
                            ]}
                            onPress={() => router.push(`/parking/${selectedSpot.id}`)}
                            accessibilityRole="button"
                            accessibilityLabel={`Ver detalhes de ${selectedSpot.name}`}
                        >
                            <Text style={styles.detailsButtonText}>Ver detalhes</Text>
                            <Ionicons name="arrow-forward" size={16} color={colors.onAccent} />
                        </Pressable>
                    </View>

                    <Pressable
                        style={({ pressed }) => [styles.correctLink, pressed && styles.pressed]}
                        onPress={() => router.push(`/parking/${selectedSpot.id}`)}
                        accessibilityRole="button"
                        accessibilityLabel={`Corrigir informação de ${selectedSpot.name}`}
                    >
                        <Text style={styles.correctLinkText}>Corrigir informação</Text>
                    </Pressable>
                </View>
            )}

            <Pressable
                style={({ pressed }) => [
                    styles.listButton,
                    softShadow(colors.shadow, 'raised'),
                    selectedSpot && styles.controlsRaised,
                    pressed && styles.pressed,
                ]}
                onPress={() => router.push('/inicio')}
                accessibilityRole="button"
                accessibilityLabel="Abrir lista de estacionamentos"
            >
                <Ionicons name="list" size={21} color={colors.primary} />
            </Pressable>

            <View style={[styles.mapControls, selectedSpot && styles.controlsRaised]}>
                {canToggleProvider && (
                    <Pressable
                        style={({ pressed }) => [
                            styles.providerButton,
                            softShadow(colors.shadow, 'raised'),
                            pressed && styles.pressed,
                        ]}
                        onPress={toggleMapProvider}
                        accessibilityRole="button"
                        accessibilityLabel={mapProvider === 'mapbox' ? 'Mudar mapa para OSM' : 'Mudar mapa para Mapbox'}
                    >
                        <Text style={styles.providerButtonText}>{mapProvider === 'mapbox' ? 'MB' : 'OSM'}</Text>
                    </Pressable>
                )}
                <MapLayerPicker onChange={setMapLayer} style={styles.layerPicker} />
            </View>

            {(fetchFailed || showingCachedData) && (
                <Pressable
                    style={({ pressed }) => [
                        styles.errorPill,
                        selectedSpot && styles.errorPillRaised,
                        pressed && styles.pressed,
                    ]}
                    onPress={() => fetchSpots(lastBbox.current)}
                    accessibilityRole="button"
                    accessibilityLabel="Sem ligação ao servidor. Tentar de novo"
                >
                    <Ionicons name={fetchFailed ? 'cloud-offline' : 'time-outline'} size={17} color={colors.card} />
                    <Text style={styles.errorPillText}>
                        {showingCachedData ? 'A mostrar os últimos dados guardados. Tocar para atualizar.' : 'Sem ligação. Tocar para tentar de novo.'}
                    </Text>
                </Pressable>
            )}
        </View>
    );
}

const createStyles = (colors: ThemeColors, topInset: number, navBottom: number) => StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: colors.background,
    },
    map: {
        flex: 1,
    },
    topOverlay: {
        position: 'absolute',
        left: 16,
        right: 16,
        gap: 10,
    },
    topRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    locatePill: {
        height: 44,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 7,
        paddingHorizontal: 16,
        borderRadius: 22,
        backgroundColor: colors.card,
    },
    locatePillDisabled: {
        opacity: 0.55,
    },
    locateText: {
        fontFamily: FONTS.semibold,
        fontSize: 13,
        color: colors.text,
    },
    searchBar: {
        minHeight: 58,
        flexDirection: 'row',
        alignItems: 'center',
        paddingLeft: 18,
        paddingRight: 8,
        borderRadius: 26,
        backgroundColor: colors.card,
    },
    searchMain: {
        flex: 1,
        minHeight: 50,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    searchLabel: {
        flex: 1,
        fontFamily: FONTS.medium,
        fontSize: 15,
        color: colors.text,
    },
    searchSpinner: {
        marginRight: 12,
    },
    listShortcut: {
        width: 42,
        height: 42,
        borderRadius: 16,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.primarySoft,
    },
    filters: {
        gap: 8,
        paddingRight: 4,
        paddingVertical: 2,
    },
    filter: {
        minHeight: 38,
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 15,
        borderRadius: 19,
        backgroundColor: colors.card,
    },
    filterActive: {
        backgroundColor: colors.primary,
        shadowColor: colors.primary,
        shadowOpacity: 0.26,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 5 },
        elevation: 4,
    },
    filterText: {
        fontFamily: FONTS.semibold,
        fontSize: 13,
        color: colors.text,
    },
    filterTextActive: {
        color: colors.onPrimary,
    },
    listButton: {
        position: 'absolute',
        left: 16,
        bottom: navBottom,
        width: 50,
        height: 50,
        borderRadius: 20,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.card,
    },
    mapControls: {
        position: 'absolute',
        right: 16,
        bottom: navBottom,
        alignItems: 'center',
        gap: 10,
    },
    controlsRaised: {
        bottom: navBottom + 232,
    },
    layerPicker: {
        position: 'relative',
    },
    providerButton: {
        width: 48,
        height: 48,
        borderRadius: 20,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.card,
    },
    providerButtonText: {
        fontFamily: FONTS.extraBold,
        fontSize: 12,
        color: colors.text,
    },
    previewCard: {
        position: 'absolute',
        left: 12,
        right: 12,
        paddingHorizontal: 16,
        paddingTop: 8,
        paddingBottom: 12,
        borderRadius: 30,
        backgroundColor: colors.card,
    },
    grabber: {
        alignSelf: 'center',
        width: 36,
        height: 4,
        borderRadius: 2,
        backgroundColor: colors.muted,
        marginBottom: 10,
    },
    previewTop: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    previewCopy: {
        flex: 1,
        minWidth: 0,
    },
    previewName: {
        fontFamily: FONTS.bold,
        fontSize: 17,
        color: colors.text,
    },
    previewMeta: {
        marginTop: 3,
        fontFamily: FONTS.regular,
        fontSize: 12,
        color: colors.textMuted,
    },
    closePreview: {
        width: 32,
        height: 32,
        borderRadius: 16,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.surfaceMuted,
    },
    trustRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        marginTop: 12,
        padding: 10,
        borderRadius: 18,
        backgroundColor: colors.surfaceMuted,
    },
    trustCopy: {
        flex: 1,
        minWidth: 0,
    },
    previewTrust: {
        fontFamily: FONTS.medium,
        fontSize: 12,
        color: colors.text,
    },
    previewFreshness: {
        marginTop: 2,
        fontFamily: FONTS.regular,
        fontSize: 11,
        color: colors.textMuted,
    },
    previewActions: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginTop: 12,
    },
    roundAction: {
        width: 44,
        height: 44,
        borderRadius: 16,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.surfaceMuted,
    },
    confirmButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 5,
        minHeight: 44,
        paddingHorizontal: 13,
        borderRadius: 16,
        backgroundColor: colors.primarySoft,
    },
    confirmButtonText: {
        fontFamily: FONTS.semibold,
        fontSize: 12,
        color: colors.primary,
    },
    detailsButton: {
        flex: 1,
        minHeight: 44,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 7,
        borderRadius: 16,
        backgroundColor: colors.accent,
    },
    detailsButtonText: {
        fontFamily: FONTS.bold,
        fontSize: 13,
        color: colors.onAccent,
    },
    correctLink: {
        alignSelf: 'center',
        marginTop: 10,
        paddingVertical: 2,
    },
    correctLinkText: {
        fontFamily: FONTS.medium,
        fontSize: 12,
        color: colors.textMuted,
    },
    errorPill: {
        position: 'absolute',
        bottom: navBottom,
        alignSelf: 'center',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        paddingHorizontal: 16,
        paddingVertical: 10,
        borderRadius: 999,
        backgroundColor: colors.danger,
    },
    errorPillRaised: {
        bottom: navBottom + 232,
    },
    errorPillText: {
        fontFamily: FONTS.semibold,
        color: colors.card,
        fontSize: 12,
    },
    disabled: {
        opacity: 0.5,
    },
    pressed: {
        opacity: 0.82,
        transform: [{ scale: 0.98 }],
    },
});
