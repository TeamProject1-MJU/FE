import WebModalFrame from '@/components/web-modal-frame';
import {
    ActivityIndicator,
    Modal,
    ScrollView,
    StyleSheet,
    View,
} from 'react-native';
import { EnterView } from '@/components/motion/enter-view';
import { MotionPressable } from '@/components/motion/motion-pressable';
import { Text } from '@/components/app-text';

import {
    selectedStationName,
    type useSelectedStation,
} from '@/hooks/use-selected-station';
import type { RoomDetail } from '@/types/room';

const NAVY = '#25212D';
const MINT = '#5C3F78';

export default function SelectedStationControls({
                                                    detail,
                                                    controller,
                                                    bottomInset,
                                                    embedded = false,
                                                }: {
    detail: RoomDetail;
    controller: ReturnType<typeof useSelectedStation>;
    bottomInset: number;
    embedded?: boolean;
}) {
    const { busy, request, notice, pick, choose, submit, cancel } = controller;
    const owner = detail.myRole === 'OWNER';
    const clearing = request?.station === null;
    const changing = !!request?.previous && !clearing;
    const targetName = request?.station
        ? selectedStationName(request.station)
        : '';
    const previousName = request?.previous
        ? selectedStationName(request.previous)
        : '';

    const noticeView = notice && (
        <View
            style={[styles.notice, notice.error && styles.error]}
            accessibilityLiveRegion="polite"
        >
            <Text style={[styles.noticeText, notice.error && styles.errorText]}>
                {notice.text}
            </Text>
            {notice.error && notice.pick && owner && (
                <Action label="다른 역 선택" onPress={pick} />
            )}
        </View>
    );

    return (
        <View style={embedded ? styles.embeddedPanel : styles.panel}>
            {detail.selectedStation && detail.confirmedAt && (
                <Text style={[styles.caption, embedded && styles.embeddedCaption]}>
                    확정 시각 ·{' '}
                    {new Intl.DateTimeFormat('ko-KR', {
                        timeZone: 'Asia/Seoul',
                        month: 'numeric',
                        day: 'numeric',
                        hour: 'numeric',
                        minute: '2-digit',
                    }).format(new Date(detail.confirmedAt))}
                </Text>
            )}

            {owner ? (
                <View style={styles.row}>
                    <Action
                        label={detail.selectedStation ? '약속역 변경' : '다른 역 선택'}
                        onPress={pick}
                        disabled={busy}
                    />
                    {detail.selectedStation && (
                        <Action
                            label="확정 해제"
                            onPress={() => choose(null)}
                            disabled={busy}
                            danger
                        />
                    )}
                </View>
            ) : (
                <Text style={[styles.caption, embedded && styles.embeddedCaption]}>방장이 최종 확정할 수 있어요</Text>
            )}

            {!request && noticeView}

            {request && (
                <Modal
                    visible
                    transparent
                    animationType="fade"
                    onRequestClose={cancel}
                >
                    <WebModalFrame>
                        <View style={styles.backdrop}>
                            <MotionPressable
                                feedback={false}
                                style={StyleSheet.absoluteFill}
                                onPress={cancel}
                                disabled={busy}
                                accessibilityLabel="확인창 닫기"
                            />
                            <EnterView
                                distance={16}
                                style={[
                                    styles.sheet,
                                    { paddingBottom: bottomInset + 20 },
                                ]}
                                accessibilityViewIsModal
                            >
                                <ScrollView contentContainerStyle={styles.sheetContent}>
                                    <Text accessibilityRole="header" style={styles.title}>
                                        {clearing
                                            ? '확정한 약속역을 해제할까요?'
                                            : `${targetName}${
                                                changing
                                                    ? '으로 변경할까요?'
                                                    : '으로 확정할까요?'
                                            }`}
                                    </Text>

                                    {changing && (
                                        <Text style={styles.transition}>
                                            {previousName} → {targetName}
                                        </Text>
                                    )}

                                    <Text style={styles.body}>
                                        {clearing
                                            ? '약속역이 미정으로 바뀌어요. 후보 목록과 투표는 그대로 유지돼요.'
                                            : '투표 결과와 관계없이 선택한 역으로 정해요. 약속 시간과 후보·투표는 그대로 유지돼요.'}
                                    </Text>

                                    {noticeView}

                                    {busy && (
                                        <View
                                            style={styles.row}
                                            accessibilityLiveRegion="polite"
                                        >
                                            <ActivityIndicator color={MINT} />
                                            <Text style={styles.body}>
                                                {clearing
                                                    ? '해제하는 중이에요'
                                                    : '약속역을 저장하는 중이에요'}
                                            </Text>
                                        </View>
                                    )}

                                    <View style={styles.sheetActions}>
                                        <Action
                                            label="취소"
                                            sheet
                                            onPress={cancel}
                                            disabled={busy}
                                        />
                                        <Action
                                            label={
                                                notice?.retry
                                                    ? '다시 시도'
                                                    : clearing
                                                        ? '확정 해제'
                                                        : changing
                                                            ? '변경하기'
                                                            : '확정하기'
                                            }
                                            sheet
                                            onPress={submit}
                                            disabled={busy}
                                            primary
                                            danger={clearing}
                                        />
                                    </View>
                                </ScrollView>
                            </EnterView>
                        </View>
                    </WebModalFrame>
                </Modal>
            )}
        </View>
    );
}

function Action({
                    label,
                    onPress,
                    disabled,
                    primary,
                    sheet,
                    danger,
                }: {
    label: string;
    onPress: () => void;
    disabled?: boolean;
    primary?: boolean;
    sheet?: boolean;
    danger?: boolean;
}) {
    return (
        <MotionPressable
            accessibilityRole="button"
            accessibilityState={{ disabled: !!disabled }}
            onPress={onPress}
            disabled={disabled}
            style={({ pressed }) => [
                styles.button,
                sheet && styles.sheetButton,
                primary && styles.primary,
                disabled && styles.disabled,
                pressed && styles.pressed,
            ]}
        >
            <Text
                style={[
                    styles.buttonText,
                    primary && styles.primaryText,
                    danger && !primary && styles.dangerText,
                ]}
            >
                {label}
            </Text>
        </MotionPressable>
    );
}

const styles = StyleSheet.create({
    panel: {
        padding: 16,
        gap: 12,
        backgroundColor: '#fff',
        borderWidth: 1,
        borderColor: '#EEEAF2',
        borderRadius: 22,
    },
    embeddedPanel: {
        marginTop: 10,
        paddingTop: 10,
        borderTopWidth: 1,
        borderTopColor: '#F1EEF4',
        gap: 4,
    },
    embeddedCaption: {
        color: '#6F6B78',
        fontSize: 12.5,
        lineHeight: 19,
    },
    row: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 10,
    },
    caption: {
        color: '#83808B',
        fontSize: 12,
        lineHeight: 19,
    },
    button: {
        minHeight: 44,
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderWidth: 1,
        borderColor: '#D9CCE4',
        borderRadius: 22,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#fff',
    },
    primary: {
        borderColor: MINT,
        backgroundColor: MINT,
    },
    buttonText: {
        color: MINT,
        fontSize: 13,
        fontWeight: '700',
    },
    dangerText: { color: MINT },
    primaryText: {
        color: '#fff',
    },
    disabled: {
        opacity: 0.5,
    },
    pressed: {
        opacity: 0.75,
    },
    notice: {
        borderRadius: 12,
        padding: 12,
        gap: 10,
        backgroundColor: '#EDE8F3',
        borderLeftWidth: 3,
        borderLeftColor: MINT,
    },
    noticeText: {
        fontSize: 13,
        lineHeight: 21,
        color: MINT,
    },
    error: {
        backgroundColor: '#fff1f0',
        borderLeftColor: '#d6455d',
    },
    errorText: {
        color: '#a13131',
    },
    backdrop: {
        flex: 1,
        backgroundColor: '#00000066',
        justifyContent: 'flex-end',
    },
    sheet: {
        width: '100%',
        maxWidth: 600,
        alignSelf: 'center',
        maxHeight: '85%',
        backgroundColor: '#fff',
        padding: 20,
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
    },
    sheetActions: { flexDirection: 'row', gap: 10 },
    sheetButton: { flex: 1, height: 52, borderRadius: 26, borderWidth: 0, backgroundColor: '#EDE8F3' },
    sheetContent: {
        gap: 16,
    },
    title: {
        color: NAVY,
        fontSize: 20,
        lineHeight: 29,
        fontWeight: '800',
    },
    transition: {
        color: NAVY,
        fontSize: 16,
        lineHeight: 24,
        fontWeight: '700',
    },
    body: {
        color: '#83808B',
        fontSize: 14,
        lineHeight: 22,
    },
});
