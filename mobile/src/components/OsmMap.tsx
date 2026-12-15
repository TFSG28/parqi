import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import { MAP_CONFIG, isValidCoordinate } from '../lib/mapConfig';

/**
 * Mapa OpenStreetMap via Leaflet num WebView.
 * Substitui o react-native-maps enquanto o Google Maps não funciona no Expo Go
 * (o SDK Google renderiza preto em alguns dispositivos com a chave partilhada).
 *
 * Suporta várias camadas de tiles: Padrão, Satélite, Dark, Light e Topo.
 * As cores de marca (clusters, polígonos, localização) seguem o tema ativo.
 */

export type MapLayer = 'standard' | 'satellite' | 'dark' | 'light' | 'topo';

/**
 * API key CARTO (basemaps raster). Desde 2026 os tiles dark/light de
 * basemaps.cartocdn.com exigem `?key=` — sem ela os tiles vêm com o
 * watermark "API key required". Grátis até 5M pedidos/mês: carto.com/basemaps/apikey
 */
const CARTO_API_KEY = process.env.EXPO_PUBLIC_CARTO_API_KEY ?? '';

// Caminho canónico rastertiles/ (o alias sem prefixo também responde, mas é o
// caminho legado; CARTO documenta o prefixado e está a reformar os rasters).
function cartoUrl(path: string): string {
    return CARTO_API_KEY
        ? `https://basemaps.cartocdn.com/rastertiles/${path}?key=${CARTO_API_KEY}`
        : `https://basemaps.cartocdn.com/rastertiles/${path}`;
}

export interface OsmMarker {
    id: string;
    latitude: number;
    longitude: number;
    color: string;
    /** Cor do "P" dentro do pin (default branco; escuro sobre laranja). */
    textColor?: string;
    status?: 'APPROVED' | 'PENDING' | 'FLAGGED' | 'REJECTED';
    /** 'pin' = sinal P (default); 'dot' = ponto pequeno (vértices de polígono). */
    kind?: 'pin' | 'dot';
}

export interface OsmMapHandle {
    centerOn: (latitude: number, longitude: number, zoom?: number) => void;
}

export interface OsmMapProps {
    center: { latitude: number; longitude: number };
    zoom?: number;
    markers?: OsmMarker[];
    /** Agrupa marcadores próximos em clusters (mapa principal). */
    cluster?: boolean;
    /** Anel do polígono, pares [latitude, longitude]. */
    polygon?: [number, number][];
    /** Linha de estacionamento na via (estacionamento ao longo da estrada). */
    polyline?: [number, number][];
    userLocation?: { latitude: number; longitude: number } | null;
    interactive?: boolean;
    /** Camada de tiles (default: Padrão/OSM). */
    layer?: MapLayer;
    /** Cor da marca (clusters, polígonos, localização do utilizador). Default azul claro. */
    brandColor?: string;
    /** Cor de destaque (linhas na via). Default laranja. */
    accentColor?: string;
    onMarkerPress?: (id: string) => void;
    onMapPress?: (coordinate: { latitude: number; longitude: number }) => void;
    /** bbox "minLon,minLat,maxLon,maxLat" após mover/zoom. */
    onBoundsChange?: (bbox: string) => void;
    style?: StyleProp<ViewStyle>;
}

const TILE_PRESETS = {
    standard: {
        url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
        maxZoom: 19,
        cssFilter: '',
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    },
    satellite: {
        url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        maxZoom: 19,
        cssFilter: '',
        attribution:
            'Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community',
    },
    dark: {
        url: cartoUrl('dark_all/{z}/{x}/{y}{r}.png'),
        maxZoom: 20,
        // dark_all da CARTO tem estradas pouco contrastadas; filtro CSS só nos
        // tiles (pins/clusters ficam intactos). Ajustar aqui para gosto.
        cssFilter: 'brightness(1.15) contrast(1.4) saturate(1.1)',
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>',
    },
    light: {
        url: cartoUrl('light_all/{z}/{x}/{y}{r}.png'),
        maxZoom: 20,
        cssFilter: '',
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>',
    },
    topo: {
        url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
        maxZoom: 19,
        maxNativeZoom: 17,
        cssFilter: '',
        attribution:
            'Map data &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors, SRTM | &copy; <a href="https://opentopomap.org">OpenTopoMap</a> (CC-BY-SA)',
    },
} as const;

function buildHtml(
    center: OsmMapProps['center'],
    zoom: number,
    interactive: boolean,
    cluster: boolean,
    markers: OsmMarker[],
    polygon: [number, number][],
    polyline: [number, number][],
    userLocation: OsmMapProps['userLocation'],
    layer: MapLayer,
    brandColor: string,
    accentColor: string
): string {
    const safeMarkers = markers.filter((marker) => isValidCoordinate(marker.latitude, marker.longitude));
    return `<!doctype html><html><head>
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css">
<link rel="stylesheet" href="https://unpkg.com/leaflet.markercluster@1.5.3/dist/MarkerCluster.css">
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<script src="https://unpkg.com/leaflet.markercluster@1.5.3/dist/leaflet.markercluster.js"></script>
<style>
html,body,#map{margin:0;height:100%;width:100%;background:#e8e8e8}
.parqi-pin,.parqi-cluster{background:transparent;border:none}
</style>
</head><body><div id="map"></div><script>
const interactive = ${interactive};    const map = L.map('map', {
    zoomControl: false,
    dragging: interactive,
    touchZoom: interactive,
    doubleClickZoom: interactive,
    scrollWheelZoom: interactive,
    boxZoom: false,
    keyboard: false,
    zoomAnimation: true,
    fadeAnimation: true,
    markerZoomAnimation: true,
    inertia: true,
    inertiaDeceleration: 2800,
    easeLinearity: 0.2,
}).setView([${center.latitude}, ${center.longitude}], ${zoom});

const LAYERS = {
    standard: { url: '${TILE_PRESETS.standard.url}', maxZoom: ${TILE_PRESETS.standard.maxZoom}, filter: '${TILE_PRESETS.standard.cssFilter}', attr: '${TILE_PRESETS.standard.attribution}' },
    satellite: { url: '${TILE_PRESETS.satellite.url}', maxZoom: ${TILE_PRESETS.satellite.maxZoom}, filter: '${TILE_PRESETS.satellite.cssFilter}', attr: '${TILE_PRESETS.satellite.attribution}' },
    dark: { url: '${TILE_PRESETS.dark.url}', maxZoom: ${TILE_PRESETS.dark.maxZoom}, filter: '${TILE_PRESETS.dark.cssFilter}', attr: '${TILE_PRESETS.dark.attribution}' },
    light: { url: '${TILE_PRESETS.light.url}', maxZoom: ${TILE_PRESETS.light.maxZoom}, filter: '${TILE_PRESETS.light.cssFilter}', attr: '${TILE_PRESETS.light.attribution}' },
    topo: { url: '${TILE_PRESETS.topo.url}', maxZoom: ${TILE_PRESETS.topo.maxZoom}, maxNativeZoom: ${TILE_PRESETS.topo.maxNativeZoom}, filter: '${TILE_PRESETS.topo.cssFilter}', attr: '${TILE_PRESETS.topo.attribution}' },
};

let tile = null;
function switchLayer(name) {
    const cfg = LAYERS[name] || LAYERS.standard;
    if (tile) { map.removeLayer(tile); }
    tile = L.tileLayer(cfg.url, { maxZoom: cfg.maxZoom, maxNativeZoom: cfg.maxNativeZoom || cfg.maxZoom, attribution: cfg.attr, subdomains: 'abcd' }).addTo(map);
    // Filtro CSS apenas no container dos tiles — pins/clusters/polígonos ficam intactos
    if (cfg.filter && tile.getContainer()) {
        tile.getContainer().style.filter = cfg.filter;
    }
}
switchLayer('${layer}');

let COLORS = { brand: '${brandColor}', accent: '${accentColor}' };

// Ink legível sobre a cor da marca (azul escuro -> branco, azul claro -> tinta)
function inkFor(hex) {
    const h = (hex || '').replace('#', '');
    if (h.length < 6) return '#FFFFFF';
    const r = parseInt(h.slice(0, 2), 16);
    const g = parseInt(h.slice(2, 4), 16);
    const b = parseInt(h.slice(4, 6), 16);
    return (0.299 * r + 0.587 * g + 0.114 * b) > 150 ? '#111111' : '#FFFFFF';
}

function pinIcon(m) {
    const text = m.textColor || '#FFFFFF';
    if (m.kind === 'dot') {
        return L.divIcon({
            className: 'parqi-pin',
            html: '<div style="width:14px;height:14px;border-radius:7px;background:' + m.color + ';border:2px solid #fff;box-shadow:0 1px 3px rgba(0,0,0,.3)"></div>',
            iconSize: [14, 14],
            iconAnchor: [7, 7],
        });
    }
    return L.divIcon({
        className: 'parqi-pin',
        html: '<div style="width:32px;height:32px;border-radius:9px;background:' + m.color + ';box-shadow:0 3px 8px rgba(0,0,0,.24);display:flex;align-items:center;justify-content:center;color:' + text + ';font-family:system-ui,sans-serif;font-weight:800;font-size:15px;line-height:1">P</div>',
        iconSize: [32, 32],
        iconAnchor: [16, 16],
    });
}

const markerLayer = ${cluster}
    ? L.markerClusterGroup({
          maxClusterRadius: ${MAP_CONFIG.clusterRadius},
          showCoverageOnHover: false,
          spiderfyOnMaxZoom: true,
          animate: true,
          animateAddingMarkers: true,
          chunkedLoading: true,
          chunkInterval: 100,
          chunkDelay: 25,
          disableClusteringAtZoom: ${MAP_CONFIG.clusterDisableZoom},
          iconCreateFunction: function (c) {
              const n = c.getChildCount();
              const size = n < 10 ? 38 : n < 100 ? 44 : 52;
              const radius = Math.round(size * 0.28);
              return L.divIcon({
                  className: 'parqi-cluster',
                  html: '<div style="width:' + size + 'px;height:' + size + 'px;border-radius:' + radius + 'px;background:' + COLORS.brand + ';box-shadow:0 3px 10px rgba(0,0,0,.26);display:flex;align-items:center;justify-content:center;color:' + inkFor(COLORS.brand) + ';font-family:system-ui,sans-serif;font-weight:700;font-size:13px">' + n + '</div>',
                  iconSize: [size, size],
              });
          },
      })
    : L.layerGroup();
markerLayer.addTo(map);

let poly = null;
let line = null;
let userDot = null;
let currentMarkers = [];
let currentPolygon = [];
let currentPolyline = [];
let currentUser = null;
let markerById = {};

function post(payload) {
    window.ReactNativeWebView.postMessage(JSON.stringify(payload));
}

function updateMarkers(list) {
    currentMarkers = list;
    const nextIds = {};
    list.forEach(function (m) {
        nextIds[m.id] = true;
        const existing = markerById[m.id];
        if (existing) {
            const position = existing.getLatLng();
            if (position.lat !== m.latitude || position.lng !== m.longitude) existing.setLatLng([m.latitude, m.longitude]);
            return;
        }
        markerById[m.id] = L.marker([m.latitude, m.longitude], { icon: pinIcon(m) })
            .on('click', function (e) {
                if (e.originalEvent) L.DomEvent.stopPropagation(e.originalEvent);
                post({ type: 'marker', id: m.id });
            })
            .addTo(markerLayer);
    });
    Object.keys(markerById).forEach(function (id) {
        if (!nextIds[id]) {
            markerLayer.removeLayer(markerById[id]);
            delete markerById[id];
        }
    });
}

function setPolygon(ring) {
    currentPolygon = ring || [];
    if (poly) { poly.remove(); poly = null; }
    if (currentPolygon.length > 1) {
        poly = L.polygon(currentPolygon, { color: COLORS.brand, weight: 2, fillColor: COLORS.brand, fillOpacity: 0.2 }).addTo(map);
    }
}

function setPolyline(pts) {
    currentPolyline = pts || [];
    if (line) { line.remove(); line = null; }
    if (currentPolyline.length > 1) {
        line = L.polyline(currentPolyline, { color: COLORS.accent, weight: 5, opacity: 0.9, dashArray: '1 8', lineCap: 'round' }).addTo(map);
    }
}

function setUser(u) {
    currentUser = u || null;
    if (userDot) { userDot.remove(); userDot = null; }
    if (currentUser) {
        userDot = L.circleMarker([currentUser.latitude, currentUser.longitude], {
            radius: 7, color: '#FFFFFF', weight: 2, fillColor: COLORS.brand, fillOpacity: 1,
        }).addTo(map);
    }
}

function setColors(brand, accent) {
    COLORS.brand = brand;
    COLORS.accent = accent;
    setPolygon(currentPolygon);
    setPolyline(currentPolyline);
    setUser(currentUser);
    updateMarkers(currentMarkers);
}

function centerOn(lat, lng, z) { map.setView([lat, lng], z || map.getZoom()); }

if (interactive) {
    map.on('click', function (e) { post({ type: 'press', latitude: e.latlng.lat, longitude: e.latlng.lng }); });
    map.on('moveend', function () {
        const b = map.getBounds();
        post({ type: 'bounds', bbox: [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()].join(',') });
    });
}

updateMarkers(${JSON.stringify(safeMarkers)});
setPolygon(${JSON.stringify(polygon)});
setPolyline(${JSON.stringify(polyline)});
setUser(${JSON.stringify(userLocation ?? null)});
</script></body></html>`;
}

export const OsmMap = forwardRef<OsmMapHandle, OsmMapProps>(function OsmMap(
    {
        center,
        zoom = 15,
        markers = [],
        cluster = false,
        polygon = [],
        polyline = [],
        userLocation = null,
        interactive = true,
        layer = 'standard',
        brandColor = '#0647AC',
        accentColor = '#FF6900',
        onMarkerPress,
        onMapPress,
        onBoundsChange,
        style,
    },
    ref
) {
    const webRef = useRef<WebView>(null);
    const loaded = useRef(false);
    // HTML construído uma vez; atualizações seguem por injectJavaScript (sem recarregar o mapa)
    const html = useRef(
        buildHtml(center, zoom, interactive, cluster, markers, polygon, polyline, userLocation, layer, brandColor, accentColor)
    ).current;

    // injectJavaScript antes do WebView carregar perde-se; onLoadEnd resincroniza tudo
    const inject = (js: string) => {
        if (loaded.current) webRef.current?.injectJavaScript(`${js} true;`);
    };

    useImperativeHandle(ref, () => ({
        centerOn: (latitude, longitude, z) => {
            inject(`centerOn(${latitude}, ${longitude}${z ? `, ${z}` : ''});`);
        },
    }));

    useEffect(() => {
        inject(`centerOn(${center.latitude}, ${center.longitude});`);
    }, [center.latitude, center.longitude]);

    useEffect(() => {
        inject(`switchLayer('${layer}');`);
    }, [layer]);

    // Cores da marca seguem o tema ativo (muda sem recarregar o mapa)
    useEffect(() => {
        inject(`setColors('${brandColor}', '${accentColor}');`);
    }, [brandColor, accentColor]);

    useEffect(() => {
        inject(`updateMarkers(${JSON.stringify(markers)});`);
    }, [markers]);

    useEffect(() => {
        inject(`setPolygon(${JSON.stringify(polygon)});`);
    }, [polygon]);

    useEffect(() => {
        inject(`setPolyline(${JSON.stringify(polyline)});`);
    }, [polyline]);

    useEffect(() => {
        inject(`setUser(${JSON.stringify(userLocation ?? null)});`);
    }, [userLocation]);

    // Aplica o estado mais recente das props quando o mapa fica pronto
    // (corrige o mapa preso no centro inicial quando a localização chega antes do load)
    const handleLoadEnd = () => {
        loaded.current = true;
        inject(
            `centerOn(${center.latitude}, ${center.longitude});` +
            `switchLayer('${layer}');` +
            `setColors('${brandColor}', '${accentColor}');` +
            `updateMarkers(${JSON.stringify(markers)});` +
            `setPolygon(${JSON.stringify(polygon)});` +
            `setPolyline(${JSON.stringify(polyline)});` +
            `setUser(${JSON.stringify(userLocation ?? null)});`
        );
    };

    const handleMessage = (event: WebViewMessageEvent) => {
        try {
            const message = JSON.parse(event.nativeEvent.data) as
                | { type: 'marker'; id: string }
                | { type: 'press'; latitude: number; longitude: number }
                | { type: 'bounds'; bbox: string };
            if (message.type === 'marker') onMarkerPress?.(message.id);
            if (message.type === 'press') onMapPress?.({ latitude: message.latitude, longitude: message.longitude });
            if (message.type === 'bounds') onBoundsChange?.(message.bbox);
        } catch {
            // mensagem não-JSON: ignora
        }
    };

    return (
        <WebView
            ref={webRef}
            source={{ html }}
            style={[styles.map, style]}
            onLoadEnd={handleLoadEnd}
            onMessage={handleMessage}
            javaScriptEnabled
            domStorageEnabled
            setBuiltInZoomControls={false}
            overScrollMode="never"
        />
    );
});

const styles = StyleSheet.create({
    map: {
        flex: 1,
        backgroundColor: '#e8e8e8',
    },
});
