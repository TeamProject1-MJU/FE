import { useEffect, useState } from 'react';
import { Modal, StyleSheet, useWindowDimensions, View } from 'react-native';
import { EnterView } from '@/components/motion/enter-view';
import { MotionPressable } from '@/components/motion/motion-pressable';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '@/components/app-text';
import Ionicons from '@expo/vector-icons/Ionicons';
import { DateTimeWheel } from '@/components/time-wheel/date-time-wheel';
import { dayLabel, timeLabel } from '@/components/time-wheel/labels';
import type { RouteTimeSelection } from '@/types/route';
import { arrivalLastDate, departureLastDate, formatRouteTimeSelection, routeTimeOptions, seoulDateTime, toRouteTimeInstant, validateRouteTimeOptions } from '@/utils/route-time';

// 시트의 토글 두 개예요. 둘 다 꺼지면 지금 출발이에요.
const TOGGLES = [
    { mode: 'departure', title: '출발 시각 설정', description: '출발 시각을 기준으로 대기 시간과 혼잡도를 반영한 경로로 안내해요.' },
    { mode: 'arrival', title: '도착 시각 설정', description: '' },
] as const;

// 라벤더 시안(#184) — 시각 선택 버튼과 출발 시각 설정 시트에 써요.
const LV_CARD = '#FFFFFF';
const LV_CARD_BORDER = '#EEEAF2';
const LV_TEXT = '#25212D';
const LV_SECONDARY = '#83808B';
const LV_MAIN = '#5C3F78';
const LV_MAIN_SOFT = '#EDE8F3';
const LV_DIVIDER = '#F1EEF4';
const LV_CLOSE_BG = '#F4F1F7';
const LV_CLOSE_ICON = '#4A4553';
const LV_TRACK_OFF = '#DCD7E3';
const LV_BACKDROP = 'rgba(37,33,45,0.42)';
const LV_ERROR = '#C0394B'; // 시안에 오류 색이 없어 기존 오류 색을 써요.

type Props = {
    value: RouteTimeSelection;
    open: boolean;
    onOpen: () => void;
    onClose: () => void;
    onChange: (value: RouteTimeSelection) => void;
};

export default function RouteTimeSelector({ value, open, onOpen, onClose, onChange }: Props) {
    const { height } = useWindowDimensions();
    const insets = useSafeAreaInsets();
    const compact = height < 700;
    const availableHeight = height - insets.top - 12;
    const bottomPadding = Math.max(insets.bottom, compact ? 12 : 34);
    // Reserve space for wrapped help/error text and the fixed actions before sizing the wheel viewport.
    const wheelHeight = Math.max(44, Math.min(220, availableHeight - bottomPadding - 400));
    const [mode, setMode] = useState<RouteTimeSelection['mode']>(value.mode);
    const [date, setDate] = useState('');
    const [time, setTime] = useState('');
    const [error, setError] = useState('');
    useEffect(() => {
        if (!open) return;
        const parts = seoulDateTime(value.mode === 'now' ? Date.now() + 60000 : value.at)!;
        const today = seoulDateTime()!.date;
        const last = departureLastDate();
        const initialDate = value.mode === 'departure' ? (parts.date < today ? today : parts.date > last ? last : parts.date) : parts.date;
        setMode(value.mode); setDate(initialDate); setTime(parts.time);
        setError('');
    }, [open, value]);

    const apply = () => {
        if (mode === 'now') { onChange({ mode }); onClose(); return; }
        const at = toRouteTimeInstant(date, time);
        if (!at) { setError('올바른 날짜와 시각을 선택해 주세요.'); return; }
        const selection = { mode, at };
        const message = validateRouteTimeOptions(routeTimeOptions(selection));
        if (message) { setError(message); return; }
        onChange(selection); onClose();
    };

    return (
        <>
            <MotionPressable style={styles.trigger} onPress={onOpen} accessibilityRole="button" accessibilityLabel="검색 시각 선택">
                <Ionicons name="time-outline" size={20} color={LV_MAIN} />
                <View style={styles.triggerText}>
                    <Text style={styles.triggerCaption}>{value.mode === 'arrival' ? '도착' : '출발'} 시각 한국 시간 기준</Text>
                    <Text style={styles.triggerValue}>{formatRouteTimeSelection(value)}</Text>
                </View>
                <Ionicons name="chevron-down" size={18} color={LV_SECONDARY} />
            </MotionPressable>
            <Modal visible={open} transparent animationType="fade" onRequestClose={onClose}>
                <View style={styles.overlay}>
                    <MotionPressable feedback={false} style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="시각 선택 닫기" />
                    <EnterView distance={16} style={[styles.sheet, styles.sheetContent, { maxHeight: availableHeight, paddingBottom: bottomPadding }]}>
                        <View style={[styles.header, compact && styles.compactHeader]}>
                            <View style={styles.headerSide} />
                            <Text style={styles.title}>{mode === 'arrival' ? '도착 시각 설정' : '출발 시각 설정'}</Text>
                            <MotionPressable style={styles.close} onPress={onClose} accessibilityRole="button" accessibilityLabel="닫기" hitSlop={4}>
                                <Ionicons name="close" size={18} color={LV_CLOSE_ICON} />
                            </MotionPressable>
                        </View>
                        {TOGGLES.map(item => {
                            const on = mode === item.mode;
                            return (
                                <MotionPressable key={item.mode} style={[styles.toggleRow, compact && styles.compactToggle, item.mode === 'arrival' && styles.toggleRowNext]}
                                    accessibilityRole="switch" accessibilityLabel={item.title} accessibilityState={{ checked: on }}
                                    onPress={() => { setMode(on ? 'now' : item.mode); setError(''); }}>
                                    <View style={styles.toggleText}>
                                        <Text style={styles.toggleTitle}>{item.title}</Text>
                                        {!!item.description && <Text style={styles.toggleDescription}>{item.description}</Text>}
                                    </View>
                                    <View style={[styles.track, on && styles.trackOn]}>
                                        <View style={[styles.knob, on && styles.knobOn]} />
                                    </View>
                                </MotionPressable>
                            );
                        })}
                        {mode !== 'now' && (
                            <>
                                <DateTimeWheel date={date} time={time} viewportHeight={wheelHeight} minDate={seoulDateTime()!.date} maxDate={mode === 'arrival' ? arrivalLastDate() : departureLastDate()}
                                    onChange={(nextDate, nextTime) => { setDate(nextDate); setTime(nextTime); setError(''); }} />
                                <Text style={styles.summary}>{dayLabel(date)} {timeLabel(time)} {mode === 'arrival' ? '도착' : '출발'}</Text>
                                <Text style={[styles.caption, styles.note, styles.noteFirst]}>{mode === 'arrival' ? '도착' : '출발'} 날짜는 {mode === 'arrival' ? arrivalLastDate() : departureLastDate()}까지 선택할 수 있어요.</Text>
                            </>
                        )}
                        {!!error && <Text style={styles.error} accessibilityRole="alert">{error}</Text>}
                        <View style={styles.actions}>
                            <MotionPressable style={[styles.button, styles.nowButton]} onPress={() => { onChange({ mode: 'now' }); onClose(); }} accessibilityRole="button">
                                <Text style={styles.nowText}>지금 출발</Text>
                            </MotionPressable>
                            <MotionPressable style={[styles.button, styles.confirm]} onPress={apply} accessibilityRole="button"><Text style={styles.confirmText}>확인</Text></MotionPressable>
                        </View>
                    </EnterView>
                </View>
            </Modal>
        </>
    );
}

const styles = StyleSheet.create({
    // 라벤더 시안(#184) — 시각 선택 버튼
    trigger: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 58, paddingVertical: 8, paddingHorizontal: 14, backgroundColor: LV_CARD, borderWidth: 1, borderColor: LV_CARD_BORDER, borderRadius: 16 },
    triggerText: { flex: 1, minWidth: 0 },
    triggerCaption: { color: LV_SECONDARY, fontSize: 11.5 },
    triggerValue: { marginTop: 1, color: LV_TEXT, fontSize: 15.5, fontWeight: '600' },
    // 출발 시각 설정 시트(#184 시안)
    overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: LV_BACKDROP },
    sheet: { width: '100%', backgroundColor: LV_CARD, borderTopLeftRadius: 26, borderTopRightRadius: 26 },
    sheetContent: { paddingTop: 8, paddingHorizontal: 20, paddingBottom: 34 },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 56 },
    compactHeader: { height: 48 },
    compactToggle: { paddingVertical: 10 },
    headerSide: { width: 36 },
    title: { color: LV_TEXT, fontSize: 17, fontWeight: '700' },
    close: { width: 36, height: 36, borderRadius: 18, backgroundColor: LV_CLOSE_BG, alignItems: 'center', justifyContent: 'center' },
    toggleRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 16, borderTopWidth: 1, borderBottomWidth: 1, borderColor: LV_DIVIDER },
    toggleRowNext: { borderTopWidth: 0 },
    toggleText: { flex: 1, minWidth: 0 },
    toggleTitle: { color: LV_TEXT, fontSize: 15.5, fontWeight: '600' },
    toggleDescription: { marginTop: 4, color: LV_SECONDARY, fontSize: 12.5, lineHeight: 19 },
    track: { width: 50, height: 30, borderRadius: 15, backgroundColor: LV_TRACK_OFF },
    trackOn: { backgroundColor: LV_MAIN },
    knob: { position: 'absolute', top: 3, left: 3, width: 24, height: 24, borderRadius: 12, backgroundColor: LV_CARD },
    knobOn: { left: 23 },
    // 휠 시안(time-picker 2a) — 선택값 줄과 그 아래 안내 문구
    summary: { marginTop: 10, textAlign: 'center', color: LV_MAIN, fontSize: 15, fontWeight: '700' },
    caption: { marginTop: 10, color: LV_SECONDARY, fontSize: 12.5, lineHeight: 19 },
    note: { textAlign: 'center' },
    noteFirst: { marginTop: 6 },
    error: { marginTop: 10, color: LV_ERROR, fontSize: 13, lineHeight: 20 },
    actions: { flexDirection: 'row', flexShrink: 0, gap: 8, marginTop: 16 },
    button: { flex: 1, height: 52, alignItems: 'center', justifyContent: 'center', borderRadius: 14 },
    nowButton: { backgroundColor: LV_MAIN_SOFT },
    nowText: { color: LV_MAIN, fontSize: 15.5, fontWeight: '600' },
    confirm: { backgroundColor: LV_MAIN },
    confirmText: { color: LV_CARD, fontSize: 15.5, fontWeight: '600' },
});
