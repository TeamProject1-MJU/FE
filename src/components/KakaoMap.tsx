import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { MotionPressable } from '@/components/motion/motion-pressable';
import { Text } from '@/components/app-text';
import { WebView } from 'react-native-webview';
import type { RouteMarkerKind } from '@/components/map/route-marker-icons';
import type { Coordinate, MapBounds } from '@/utils/home-map';
import { buildMapHtml, isAllowedMapNavigation, parseMapMessage } from '@/components/map/map-html';
import { usePrefersReducedMotion } from '@/hooks/use-reduced-motion';

/** kind가 있는 경로 마커는 전용 아이콘, 그 외에는 기존 color·isSupported 색의 점이에요. */
export type MapMarker = Coordinate & { id: number; isSupported: boolean; color?: string; kind?: RouteMarkerKind };
/** points 는 { latitude, longitude } 순서예요. dashed 는 점선(도보)이에요. */
export type MapLine = { id: number; color: string; points: Coordinate[]; dashed?: boolean };
export type KakaoMapProps = {
    center: Coordinate;
    myLocation: Coordinate | null;
    markers: MapMarker[];
    centerRevision?: number;
    bottomInset?: number;
    onRegionChange: (bounds: MapBounds, level: number) => void;
    onError?: () => void;
    selectedStationId?: number | null;
    selectedStationName?: string;
    selectedStationColor?: string;
    onStationPress?: (id: number) => void;
    onMapPress?: () => void;
    /** 선택 값: 폴리라인. 넘기지 않으면 홈 지도처럼 선을 그리지 않아요. */
    lines?: MapLine[];
    /** 선택 값: 이 범위가 다 보이게 맞춰요. fitRevision 이 바뀔 때만 맞추고, 같은 번호로는 다시 맞추지 않아요. */
    fitBounds?: MapBounds | null;
    fitRevision?: number;
    /** 선택 값: 웹 지도 영역의 접근성 이름 */
    label?: string;
};

export default function KakaoMap({ center, myLocation, markers, centerRevision = 0, bottomInset = 0, onRegionChange, onError, lines, fitBounds, fitRevision = 0, selectedStationId, selectedStationName, selectedStationColor, onStationPress, onMapPress }: KakaoMapProps) {
    const key = process.env.EXPO_PUBLIC_KAKAO_MAP_JS_KEY?.trim() ?? '';
    const source = useMemo(() => ({ html: buildMapHtml(key), baseUrl: 'https://localhost' }), [key]);
    const web = useRef<WebView>(null);
    const [attempt, setAttempt] = useState(0);
    const [ready, setReady] = useState(false);
    // 페이지가 다시 불러와지면(iOS가 숨긴 WebView를 다시 띄울 때) ready 가 또 와요. 그때마다 상태를 다시 보내요.
    const [loads, setLoads] = useState(0);
    const [failed, setFailed] = useState(false);
    const failRef = useRef(onError);
    useEffect(() => { failRef.current = onError; }, [onError]);
    const fail = () => { setFailed(true); failRef.current?.(); };
    const stationSelection = !!onStationPress;
    const reduceMotion = usePrefersReducedMotion();

    useEffect(() => {
        if (!key || ready || failed) return;
        const timer = setTimeout(() => { setFailed(true); failRef.current?.(); }, 15000);
        return () => clearTimeout(timer);
    }, [attempt, key, ready, failed]);
    useEffect(() => {
        if (!ready || failed) return;
        // 선택 값은 넘겼을 때만 메시지에 넣어요. 홈 지도의 메시지는 이전과 같아요.
        const fit = fitBounds ? { bounds: fitBounds, revision: fitRevision } : undefined;
        const selection = stationSelection ? { stationSelection: true, selectedStationId: selectedStationId ?? null, selectedStationName, selectedStationColor, ...(reduceMotion ? { reduceMotion: true } : {}) } : {};
        web.current?.postMessage(JSON.stringify({ type: 'state', center, myLocation, markers, revision: centerRevision, lines, fit, ...selection }));
    }, [ready, loads, failed, center, myLocation, markers, centerRevision, lines, fitBounds, fitRevision, selectedStationId, selectedStationName, selectedStationColor, stationSelection, reduceMotion]);

    return <View style={[styles.container, { marginBottom: bottomInset }]}>
        {!!key && !failed && <WebView
            key={attempt}
            ref={web}
            style={styles.container}
            source={source}
            // WebView는 whitelist 밖 URL을 OS 브라우저로 보내므로 HTTPS는 아래 도메인 검사에서 직접 차단해요.
            originWhitelist={['https://*']}
            onShouldStartLoadWithRequest={request => isAllowedMapNavigation(request.url)}
            onOpenWindow={() => { /* 새 창 이동을 허용하지 않아요. */ }}
            javaScriptCanOpenWindowsAutomatically={false}
            allowsInlineMediaPlayback={false}
            geolocationEnabled={false}
            sharedCookiesEnabled={false}
            onError={fail}
            onHttpError={fail}
            onContentProcessDidTerminate={fail}
            onMessage={event => {
                const message = parseMapMessage(event.nativeEvent.data);
                if (message?.type === 'ready') { setReady(true); setLoads(v => v + 1); }
                else if (message?.type === 'error') fail();
                else if (message?.type === 'region') onRegionChange(message.bounds, message.level);
                else if (message?.type === 'stationPress') onStationPress?.(message.id);
                else if (message?.type === 'mapPress') onMapPress?.();
            }}
        />}
        {(!key || failed) && <View style={styles.error}>
            <Text style={styles.text}>지도를 불러오지 못했어요. 연결과 지도 설정을 확인해 주세요.</Text>
            <MotionPressable accessibilityRole="button" onPress={() => { setReady(false); setFailed(false); setAttempt(v => v + 1); }} style={styles.retry}>
                <Text style={styles.text}>다시 시도</Text>
            </MotionPressable>
        </View>}
    </View>;
}
const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#eef1f5' },
    error: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center', padding: 28 },
    text: { color: '#0f1c3f', textAlign: 'center', fontSize: 13 },
    retry: { marginTop: 12, padding: 12, borderRadius: 12, backgroundColor: '#fff' },
});
