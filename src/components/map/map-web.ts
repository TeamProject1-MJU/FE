import type { KakaoMapProps } from '@/components/KakaoMap';
import { isRouteMarkerKind, ROUTE_MARKER_ICONS } from '@/components/map/route-marker-icons';
import { isHexColor, isValidMapLines, isValidMapSelection } from '@/components/map/map-html';
import { MAP_MOTION_CSS, STATION_GESTURE_GUARD_MS, STATION_HIT_STYLE, STATION_PRESS_DEDUPE_MS, STATION_TAP_SLOP_PX, mapModelElement, trainModelSvg } from '@/components/map/map-models';
import { isCoordinate, isMapBounds, isMapLevel, shouldShowStations, type Coordinate, type MapBounds } from '@/utils/home-map';

type Point = { getLat(): number; getLng(): number };
type Overlay = { setMap(map: WebMap | null): void };
type WebMap = {
    setCenter(point: Point): void;
    getCenter(): Point;
    getLevel(): number;
    getBounds(): { getSouthWest(): Point; getNorthEast(): Point };
    relayout(): void;
    setBounds?(bounds: unknown, top?: number, right?: number, bottom?: number, left?: number): void;
};
export type MapSdk = {
    load(callback: () => void): void;
    LatLng: new (latitude: number, longitude: number) => Point;
    Map: new (container: HTMLElement, options: { center: Point; level: number }) => WebMap;
    CustomOverlay: new (options: { map: WebMap; position: Point; content: HTMLElement; xAnchor?: number; yAnchor: number; zIndex: number }) => Overlay;
    /** 선을 쓰는 지도만 필요해요. 선이 없는 홈 지도는 이 값이 없어도 동작해요. */
    Polyline?: new (options: { map: WebMap; path: Point[]; strokeWeight: number; strokeColor: string; strokeOpacity: number; strokeStyle: string }) => Overlay;
    LatLngBounds?: new (sw: Point, ne: Point) => unknown;
    event: {
        preventMap?(): void;
        addListener(map: WebMap, event: string, callback: () => void): void;
        removeListener(map: WebMap, event: string, callback: () => void): void;
    };
};
type MapWindow = Window & { kakao?: { maps?: MapSdk } };
const SCRIPT_ID = 'linkro-kakao-maps-sdk';
const loads = new WeakMap<Document, { key: string; promise: Promise<MapSdk> }>();

export function mapSdkUrl(key: string) {
    return `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${encodeURIComponent(key.trim())}&autoload=false`;
}

/** 페이지 단위로 로딩을 공유하고 실패한 스크립트만 제거하여 재시도를 허용해요. */
export function loadMapSdk(key: string, host: MapWindow = window): Promise<MapSdk> {
    key = key.trim();
    if (!key) return Promise.reject(new Error('Map SDK key unavailable'));
    const doc = host.document;
    const existing = loads.get(doc);
    if (existing) return existing.key === key ? existing.promise : Promise.reject(new Error('Map SDK configuration changed'));
    const promise = new Promise<MapSdk>((resolve, reject) => {
        let settled = false;
        let script: HTMLScriptElement | null = null;
        const cleanup = () => {
            clearTimeout(timer);
            script?.removeEventListener('load', loaded);
            script?.removeEventListener('error', failed);
        };
        const failed = () => {
            if (settled) return;
            settled = true;
            cleanup();
            script?.remove();
            reject(new Error('Map SDK unavailable'));
        };
        const loaded = () => {
            if (settled) return;
            try {
                const sdk = host.kakao?.maps;
                if (!sdk) { failed(); return; }
                sdk.load(() => {
                    if (settled) return;
                    if (!sdk.Map || !sdk.LatLng || !sdk.CustomOverlay) { failed(); return; }
                    settled = true;
                    cleanup();
                    resolve(sdk);
                });
            } catch { failed(); }
        };
        const timer = setTimeout(failed, 15000);
        if (host.kakao?.maps) { loaded(); return; }
        const previous = doc.getElementById(SCRIPT_ID);
        if (previous) { failed(); return; }
        try {
            script = doc.createElement('script');
            script.id = SCRIPT_ID;
            script.async = true;
            script.src = mapSdkUrl(key);
            script.addEventListener('load', loaded);
            script.addEventListener('error', failed);
            doc.head.appendChild(script);
        } catch { failed(); }
    });
    loads.set(doc, { key, promise });
    void promise.catch(() => { if (loads.get(doc)?.promise === promise) loads.delete(doc); });
    return promise;
}

type MapState = Pick<KakaoMapProps, 'center' | 'myLocation' | 'markers' | 'centerRevision' | 'lines' | 'fitBounds' | 'fitRevision' | 'selectedStationId' | 'selectedStationName' | 'selectedStationColor'> & { stationSelection?: boolean; reduceMotion?: boolean };

const MOTION_STYLE_ID = 'linkro-map-motion';

function ensureMapMotionStyle(doc: Document) {
    if (doc.getElementById(MOTION_STYLE_ID)) return;
    const style = doc.createElement('style');
    style.id = MOTION_STYLE_ID;
    style.textContent = MAP_MOTION_CSS;
    doc.head.appendChild(style);
}

function prefersReducedMapMotion(view: (Window & typeof globalThis) | null) {
    try { return !!view?.matchMedia?.('(prefers-reduced-motion: reduce)').matches; }
    catch { return false; }
}
/** 네이티브 WebView 안의 검증과 같은 규칙이에요. 하나라도 틀리면 갱신 전체를 무시해요. */
export function validMapState(state: MapState) {
    return isValidMapSelection(state) && isCoordinate(state.center) && (state.myLocation === null || isCoordinate(state.myLocation))
        && Number.isSafeInteger(state.centerRevision ?? 0) && Array.isArray(state.markers) && state.markers.length <= 500
        && state.markers.every(marker => isCoordinate(marker) && Number.isSafeInteger(marker.id) && typeof marker.isSupported === 'boolean'
            && (marker.color === undefined || isHexColor(marker.color))
            && (marker.kind === undefined || isRouteMarkerKind(marker.kind)))
        && (state.lines === undefined || isValidMapLines(state.lines))
        && (state.fitBounds === undefined || state.fitBounds === null || isMapBounds(state.fitBounds))
        && Number.isSafeInteger(state.fitRevision ?? 0);
}

export function mapBounds(map: WebMap): MapBounds | null {
    const bounds = map.getBounds();
    const sw = bounds.getSouthWest(); const ne = bounds.getNorthEast();
    const result = { minLng: sw.getLng(), minLat: sw.getLat(), maxLng: ne.getLng(), maxLat: ne.getLat() };
    return isMapBounds(result) ? result : null;
}

/** React와 분리한 웹 지도 수명 주기. 홈의 디바운스에 bounds를 그대로 전달해요. */
export function createWebMap(container: HTMLElement, sdk: MapSdk, initial: MapState,
    callbacks: { onRegionChange(bounds: MapBounds, level: number): void; onReady(): void; onError(): void; onStationPress?(id: number): void; onMapPress?(): void }) {
    if (!validMapState(initial)) throw new Error('Invalid map state');
    ensureMapMotionStyle(container.ownerDocument);
    const point = (p: Coordinate) => new sdk.LatLng(p.latitude, p.longitude);
    const map = new sdk.Map(container, { center: point(initial.center), level: 5 });
    let disposed = false;
    let markerOverlays: Overlay[] = [];
    let lineOverlays: Overlay[] = [];
    let me: Overlay | null = null;
    let lastCenter: Coordinate | null = null;
    let lastRevision: number | undefined;
    let lastFit: number | undefined;
    let markerSig = '';
    let locationSig = '';
    let state = initial;
    let selected: Overlay | null = null;
    let selectedEl: HTMLElement | null = null;
    let selectedSig = '';
    let selectedId = 0;
    let selectedLat = 0;
    let selectedLng = 0;
    let stationGestureAt = 0;
    let lastPressAt = 0;
    let lastPressId = 0;
    const drop = (list: Overlay[]) => { list.forEach(overlay => overlay.setMap(null)); };
    const noteStationGesture = () => { stationGestureAt = Date.now(); };
    const emitStation = (id: number) => {
        noteStationGesture();
        const now = Date.now();
        if (id === lastPressId && now - lastPressAt < STATION_PRESS_DEDUPE_MS) return;
        lastPressAt = now; lastPressId = id;
        if (!disposed) callbacks.onStationPress?.(id);
    };
    const bindStation = (hit: HTMLElement, id: number) => {
        let sx = 0; let sy = 0; let tracking = false;
        const stop = (event: Event) => { event.stopPropagation(); sdk.event.preventMap?.(); };
        hit.addEventListener('mousedown', event => { stop(event); noteStationGesture(); });
        hit.addEventListener('touchstart', event => {
            stop(event); noteStationGesture();
            const touch = event.changedTouches[0];
            if (touch) { sx = touch.clientX; sy = touch.clientY; tracking = true; }
        }, { passive: false });
        hit.addEventListener('touchend', event => {
            stop(event); noteStationGesture();
            if (!tracking) return;
            tracking = false;
            const touch = event.changedTouches[0];
            if (!touch || Math.abs(touch.clientX - sx) > STATION_TAP_SLOP_PX || Math.abs(touch.clientY - sy) > STATION_TAP_SLOP_PX) return;
            emitStation(id);
        });
        hit.addEventListener('touchcancel', () => { tracking = false; });
        hit.addEventListener('click', event => { stop(event); emitStation(id); });
        hit.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); emitStation(id); } });
    };
    const dot = (p: Coordinate & { id?: number }, color: string, mine: boolean, filled = mine) => {
        let el = container.ownerDocument.createElement('div');
        el.style.cssText = `${filled ? `width:16px;height:16px;border:3px solid white;background-color:${color}` : `box-sizing:border-box;width:14px;height:14px;border:3px solid ${color};background-color:white`};border-radius:50%;box-shadow:0 1px 4px #555;pointer-events:none`;
        const id = p.id;
        if (!mine && state.stationSelection && id !== undefined && id > 0) {
            const hit = container.ownerDocument.createElement('div'); hit.className = 'station-hit';
            hit.style.cssText = STATION_HIT_STYLE;
            hit.setAttribute('role', 'button'); hit.setAttribute('aria-label', '역 선택'); hit.tabIndex = 0;
            hit.appendChild(el); bindStation(hit, id); el = hit;
        }
        return new sdk.CustomOverlay({ map, position: point(p), content: el, yAnchor: 0.5, zIndex: mine ? 2 : 1 });
    };
    const model = (p: Coordinate, train: boolean, label: string, color: string, enter: boolean) => {
        const el = mapModelElement(container.ownerDocument, train, label, color, enter);
        const overlay = new sdk.CustomOverlay({ map, position: point(p), content: el, yAnchor: 1, zIndex: train ? 3 : 2 });
        if (el.parentElement) el.parentElement.style.pointerEvents = 'none';
        return { overlay, el };
    };
    const paintTrain = (el: HTMLElement, label: string, color: string) => {
        const name = el.firstElementChild;
        if (name) name.textContent = label;
        const image = el.querySelector('img');
        if (image) image.src = `data:image/svg+xml;utf8,${encodeURIComponent(trainModelSvg(color))}`;
    };
    const selectedModel = () => {
        const levelOk = !!state.stationSelection && shouldShowStations(map.getLevel());
        const marker = levelOk ? state.markers.find(item => item.id === state.selectedStationId) : undefined;
        const sig = marker ? [marker.id, marker.latitude, marker.longitude, state.selectedStationName ?? '', state.selectedStationColor ?? ''].join('|') : '';
        if (sig === selectedSig) return;
        const label = state.selectedStationName ?? '선택한 역';
        const color = state.selectedStationColor ?? '#5C3F78';
        if (marker && selected && selectedEl && marker.id === selectedId && marker.latitude === selectedLat && marker.longitude === selectedLng) {
            selectedSig = sig; paintTrain(selectedEl, label, color); return;
        }
        const enter = !!marker && marker.id !== selectedId && !state.reduceMotion && !prefersReducedMapMotion(container.ownerDocument.defaultView);
        selectedSig = sig; selectedId = marker?.id ?? 0; selectedLat = marker?.latitude ?? 0; selectedLng = marker?.longitude ?? 0;
        selected?.setMap(null); selected = null; selectedEl = null;
        if (!marker) return;
        const built = model(marker, true, label, color, enter);
        selected = built.overlay; selectedEl = built.el;
    };
    const markersSignature = (value: MapState) => `${value.stationSelection ? '1' : '0'}#${value.markers.map(marker => [marker.id, marker.latitude, marker.longitude, marker.isSupported ? 1 : 0, marker.color ?? '', marker.kind ?? ''].join(',')).join(';')}`;
    const locationSignature = (value: MapState) => `${value.stationSelection ? '1' : '0'}#${value.myLocation ? `${value.myLocation.latitude},${value.myLocation.longitude}` : ''}`;
    const routeMarker = (marker: MapState['markers'][number]) => {
        if (marker.kind === undefined) {
            markerOverlays.push(dot(marker, marker.color ?? (marker.isSupported ? '#5C3F78' : '#B9B5C0'), false, marker.color !== undefined));
            return;
        }
        const icon = ROUTE_MARKER_ICONS[marker.kind];
        const el = container.ownerDocument.createElement('img');
        el.src = icon.uri; el.alt = icon.label; el.draggable = false;
        el.style.cssText = `display:block;width:${icon.width}px;height:${icon.height}px;border:0;padding:0;pointer-events:none;user-select:none`;
        markerOverlays.push(new sdk.CustomOverlay({ map, position: point(marker), content: el,
            xAnchor: icon.xAnchor, yAnchor: icon.yAnchor, zIndex: marker.kind === 'destination' ? 4 : 3 }));
    };
    const region = () => {
        if (disposed) return;
        try { selectedModel(); const bounds = mapBounds(map); const level = map.getLevel(); if (bounds && isMapLevel(level)) callbacks.onRegionChange(bounds, level); }
        catch { callbacks.onError(); }
    };
    const ready = () => { if (!disposed) callbacks.onReady(); };
    const update = (next: MapState) => {
        if (disposed || !validMapState(next)) return;
        state = next;
        if (!lastCenter || lastCenter.latitude !== state.center.latitude || lastCenter.longitude !== state.center.longitude || lastRevision !== (state.centerRevision ?? 0)) {
            map.setCenter(point(state.center));
            lastCenter = { ...state.center }; lastRevision = state.centerRevision ?? 0;
        }
        lineOverlays.forEach(overlay => overlay.setMap(null)); lineOverlays = [];
        const Polyline = sdk.Polyline;
        if (state.lines?.length && Polyline) {
            state.lines.forEach(line => lineOverlays.push(new Polyline({ map, path: line.points.map(point), strokeWeight: 6,
                strokeColor: line.color, strokeOpacity: 0.9, strokeStyle: line.dashed ? 'shortdash' : 'solid' })));
        }
        // 선택만 바뀌면 역 점을 다시 만들지 않아요. 누르는 도중 사라지면 탭이 끊기고 검게 깜빡여요.
        const nextMarkers = markersSignature(state);
        if (nextMarkers !== markerSig) {
            markerSig = nextMarkers; drop(markerOverlays); markerOverlays = [];
            state.markers.forEach(routeMarker);
        }
        const nextLocation = locationSignature(state);
        if (nextLocation !== locationSig) {
            locationSig = nextLocation; me?.setMap(null); me = null;
            if (state.myLocation) {
                me = state.stationSelection
                    ? model(state.myLocation, false, '나', '#5C3F78', false).overlay
                    : dot(state.myLocation, '#2879ef', true);
            }
        }
        selectedModel();
        // 범위 맞춤은 번호가 바뀔 때만 해요. 같은 번호로 다시 오면 사용자가 움직인 지도를 그대로 둬요.
        const fit = state.fitBounds; const revision = state.fitRevision ?? 0;
        if (fit && lastFit !== revision && sdk.LatLngBounds && map.setBounds) {
            map.setBounds(new sdk.LatLngBounds(new sdk.LatLng(fit.minLat, fit.minLng), new sdk.LatLng(fit.maxLat, fit.maxLng)), 40, 40, 40, 40);
            lastFit = revision;
        }
    };
    const mapPress = () => {
        if (disposed || !state.stationSelection) return;
        if (Date.now() - stationGestureAt < STATION_GESTURE_GUARD_MS) return;
        callbacks.onMapPress?.();
    };
    const dispose = () => {
        if (disposed) return;
        disposed = true;
        sdk.event.removeListener(map, 'idle', region);
        sdk.event.removeListener(map, 'tilesloaded', ready);
        sdk.event.removeListener(map, 'click', mapPress);
        selected?.setMap(null); selected = null; selectedEl = null;
        me?.setMap(null); me = null;
        drop(markerOverlays); drop(lineOverlays);
        container.replaceChildren();
    };
    try {
        sdk.event.addListener(map, 'idle', region);
        sdk.event.addListener(map, 'tilesloaded', ready);
        sdk.event.addListener(map, 'click', mapPress);
        update(initial);
        region();
    } catch (error) { dispose(); throw error; }
    return {
        update,
        dispose,
        resize() {
            if (disposed) return;
            // 시트 높이가 달라져도 사용자가 이동한 지도 중심을 유지해요.
            const center = map.getCenter(); map.relayout(); map.setCenter(center); region();
        },
    };
}
