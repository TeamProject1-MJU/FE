import Passenger from '@/components/passenger';
import { useEffect, useRef, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, Platform, ScrollView, Share, StyleSheet, View } from 'react-native';
import { MotionPressable } from '@/components/motion/motion-pressable';
import { Text, TextInput } from '@/components/app-text';
import * as Clipboard from 'expo-clipboard';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';

import { CalendarModal, TimeWheelModal, formatAppointmentDateLabel, formatAppointmentTimeLabel } from '@/components/rooms/appointment-picker';
import { playSound } from '@/components/sound/play-sound';
import { formatAppointmentParam, formatMonthDay, formatTime } from '@/constants/home-mock';
import { ApiError, isAuthError } from '@/services/api/errors';
import { createRoom, isRoomCreateOutcomeUnknown, ROOM_CREATE_UNKNOWN_NOTICE, ROOM_NAME_MAX, roomNameLength, validateRoomName } from '@/services/room';
import { RoomError, type CreatedRoom } from '@/types/room';

const NAVY = '#25212D';
const SECONDARY = '#83808B';
const BORDER = '#E8E4ED';
const WHITE = '#ffffff';
const BG = '#F7F5FA';
const RED = '#C64F65';
const MINT = '#5C3F78';
const MINT_DEEP = '#5C3F78';
const MINT_SOFT = '#EDE8F3';

/**
 * 새 약속방 만들기 (#42·#43, 상세설계서 그림 26 ❸·그림 27 ❺, API 명세 7.1 POST /rooms)
 *
 * 방 이름(1~30자)과 선택 사항인 약속 시각으로 방을 만들어요. 서버·mock 모두 정원은 4명이에요.
 * 만든 사람이 방장(OWNER)이고 처음 인원은 1명입니다. 결과는 약속방 목록에도 반영됩니다.
 * 생성 후에는 초대 코드를 확인·복사하고 약속방으로 들어갑니다(초대 코드는 방장에게만, 그림 28 ❻).
 * 테스트용: /rooms/new?mock=error → 첫 생성 실패
 *
 * 생성 결과를 알 수 없을 때(#144, isRoomCreateOutcomeUnknown: 응답 유실·시간 초과·2xx 파싱 실패·5xx)는
 * 서버가 방을 만들었을 수 있어서 실패 안내 대신 "방 목록 확인"을 안내해요. 자동으로 다시 보내지 않고,
 * 사용자가 다시 만들 때는 버튼 문구를 "그래도 새로 만들기"로 바꿔 한 번 더 생각하게 해요.
 * 이름만으로 방금 만든 방이라고 단정하지 않고, 같은 이름의 방을 여러 개 만드는 것도 막지 않아요.
 */
export default function NewRoomScreen() {
    const insets = useSafeAreaInsets();
    const { mock } = useLocalSearchParams<{ mock?: string }>();
    const [failNext, setFailNext] = useState(mock === 'error');
    const [created, setCreated] = useState<{ room: CreatedRoom; at: Date | null } | null>(null);
    const [roomName, setRoomName] = useState('');
    const [nameFocused, setNameFocused] = useState(false);
    const [date, setDate] = useState('');
    const [time, setTime] = useState('');
    const [calendarOpen, setCalendarOpen] = useState(false);
    const [timeOpen, setTimeOpen] = useState(false);
    const [notice, setNotice] = useState('');
    /** 마지막 생성 요청의 결과를 알 수 없음 (#144) */
    const [outcomeUnknown, setOutcomeUnknown] = useState(false);
    const [saving, setSaving] = useState(false);
    const submitting = useRef(false);
    const mounted = useRef(true);
    useEffect(() => {
        mounted.current = true;
        return () => { mounted.current = false; };
    }, []);

    const goBack = () => (router.canGoBack() ? router.back() : router.replace('/rooms'));

    const nameLength = roomNameLength(roomName);

    const submit = async () => {
        if (submitting.current) return;
        const nameError = validateRoomName(roomName);
        if (nameError) return setNotice(nameError);
        // 약속 시각은 선택 (명세: 시각 없는 방도 있음). 날짜·시간 중 하나만 고르면 안내합니다.
        if (!!date !== !!time) return setNotice('약속 날짜와 시간을 모두 고르거나, 둘 다 비워 두세요.');

        let at: Date | null = null;
        if (date && time) {
            const [y, m, d] = date.split('-').map(Number);
            const [h, min] = time.split(':').map(Number);
            at = new Date(y, m - 1, d, h, min);
            if (at.getTime() < Date.now()) return setNotice('현재 이후의 약속 날짜와 시간을 선택해 주세요.');
        }

        submitting.current = true;
        let succeeded = false;
        setNotice('');
        setOutcomeUnknown(false);
        setSaving(true);
        try {
            const fail = failNext;
            setFailNext(false); // 다시 시도하면 성공하도록
            const room = await createRoom({ name: roomName, appointmentAt: at ? at.toISOString() : null }, fail);
            succeeded = true;
            if (mounted.current) {
                playSound('tick');
                setCreated({ room, at: room.appointmentAt ? new Date(room.appointmentAt) : null });
            }
        } catch (error) {
            if (!mounted.current || error instanceof ApiError && (isAuthError(error) || error.code.startsWith('TOKEN_'))) return;
            // 실패해도 입력값은 그대로 둡니다.
            if (isRoomCreateOutcomeUnknown(error)) { setOutcomeUnknown(true); return; }
            setNotice(error instanceof RoomError ? error.message : '약속방을 만들지 못했어요. 다시 시도해 주세요.');
        } finally {
            if (!succeeded) submitting.current = false;
            if (mounted.current) setSaving(false);
        }
    };

    const clearAppointment = () => {
        setDate('');
        setTime('');
        setNotice('');
    };

    if (created) {
        return <CreatedView room={created.room} at={created.at} topInset={insets.top} bottomInset={insets.bottom} />;
    }

    return (
        <View style={styles.root}>
            <StatusBar style="dark" />
            <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
                <MotionPressable onPress={goBack} style={styles.backButton} accessibilityLabel="뒤로 가기">
                    <Ionicons name="chevron-back" size={25} color={NAVY} />
                </MotionPressable>
                <Text style={styles.headerText}>새 약속방</Text>
                <View style={styles.backButton} />
            </View>

            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
                <View style={styles.formCard}>
                    <View style={styles.labelRow}>
                        <Text style={styles.label}>약속방 이름</Text>
                        <Text style={[styles.counter, nameLength > ROOM_NAME_MAX && { color: RED }]}>
                            {nameLength}/{ROOM_NAME_MAX}
                        </Text>
                    </View>
                    <TextInput
                        onFocus={() => setNameFocused(true)}
                        onBlur={() => setNameFocused(false)}
                        style={[styles.input, nameFocused && styles.inputFocused, nameLength > ROOM_NAME_MAX && styles.inputError]}
                        placeholder="예: 금요일 저녁"
                        placeholderTextColor="#A8A3B0"
                        value={roomName}
                        editable={!saving}
                        onChangeText={value => {
                            setRoomName(value);
                            setNotice('');
                        }}
                    />
                    <Text style={styles.label}>
                        약속 날짜 <Text style={styles.optional}>(선택)</Text>
                    </Text>
                    <MotionPressable style={styles.selectBox} onPress={() => setCalendarOpen(true)}>
                        <Ionicons name="calendar-outline" size={21} color={MINT_DEEP} />
                        <Text style={[styles.selectText, !date && styles.placeholder]}>{date ? formatAppointmentDateLabel(date) : '달력에서 날짜 선택'}</Text>
                        <Ionicons name="chevron-down" size={17} color={SECONDARY} />
                    </MotionPressable>
                    <Text style={styles.label}>
                        약속 시간 <Text style={styles.optional}>(선택)</Text>
                    </Text>
                    <MotionPressable style={styles.selectBox} onPress={() => setTimeOpen(true)}>
                        <Ionicons name="time-outline" size={21} color={MINT_DEEP} />
                        <Text style={[styles.selectText, !time && styles.placeholder]}>{time ? formatAppointmentTimeLabel(time) : '스크롤하여 시간 선택'}</Text>
                        <Ionicons name="chevron-down" size={17} color={SECONDARY} />
                    </MotionPressable>
                    {date || time ? (
                        <MotionPressable onPress={clearAppointment} style={styles.clearLink} accessibilityRole="button">
                            <Ionicons name="close-circle" size={15} color={MINT_DEEP} />
                            <Text style={styles.clearText}>약속 시각 지우기</Text>
                        </MotionPressable>
                    ) : (
                        <Text style={styles.hint}>약속 시각은 나중에 방장이 정해도 돼요.</Text>
                    )}

                    <View style={styles.infoRow}>
                        <Ionicons name="information-circle-outline" size={17} color={MINT_DEEP} />
                        <Text style={styles.infoText}>최대 4명까지 함께할 수 있고, 만든 사람이 방장이 돼요.</Text>
                    </View>

                    {!!notice && <Text style={styles.notice}>{notice}</Text>}

                    {outcomeUnknown && (
                        <View style={styles.unknownBox} accessibilityRole="alert">
                            <Text style={styles.unknownText}>{ROOM_CREATE_UNKNOWN_NOTICE}</Text>
                            <MotionPressable
                                style={({ pressed }) => [styles.unknownButton, pressed && styles.pressed]}
                                // 목록 화면은 들어올 때마다 서버 목록을 다시 조회해요.
                                onPress={() => router.dismissTo('/rooms')}
                                disabled={saving}
                                accessibilityRole="button"
                            >
                                <Text style={styles.unknownButtonText}>방 목록 확인</Text>
                            </MotionPressable>
                        </View>
                    )}

                    <MotionPressable
                        style={({ pressed }) => [styles.primaryButton, saving && styles.disabled, pressed && styles.pressed]}
                        onPress={submit}
                        disabled={saving}
                        accessibilityRole="button"
                    >
                        {saving ? <ActivityIndicator color={WHITE} /> : <Text style={styles.primaryText}>{outcomeUnknown ? '그래도 새로 만들기' : '약속방 만들기'}</Text>}
                    </MotionPressable>
                </View>
            </ScrollView>

            <CalendarModal
                visible={calendarOpen}
                value={date}
                onClose={() => setCalendarOpen(false)}
                onConfirm={value => {
                    setDate(value);
                    setNotice('');
                }}
            />
            <TimeWheelModal
                visible={timeOpen}
                value={time || '19:00'}
                onClose={() => setTimeOpen(false)}
                onConfirm={value => {
                    setTime(value);
                    setNotice('');
                }}
            />
        </View>
    );
}

/** 생성 완료: 초대 코드 확인·복사 → 약속방으로 */
function CreatedView({
                         room,
                         at,
                         topInset,
                         bottomInset,
                     }: {
    room: CreatedRoom;
    at: Date | null;
    topInset: number;
    bottomInset: number;
}) {
    const [copied, setCopied] = useState(false);

    const copy = async () => {
        await Clipboard.setStringAsync(room.roomCode);
        playSound('tick');
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
    };

    const share = () => {
        Share.share({ message: `LinkRo 약속방 "${room.name}"에 초대할게요. 초대 코드: ${room.roomCode}` }).catch(() => undefined);
    };

    const enter = () => {
        // 목록 → 새 약속방 자리를 약속방으로 바꿉니다. 뒤로 가면 목록으로 돌아갑니다.
        router.replace({
            pathname: '/rooms/[roomId]',
            params: {
                roomId: room.id,
                roomName: room.name,
                appointmentAt: at ? formatAppointmentParam(at) : '',
                maxMembers: String(room.maxMembers),
            },
        });
    };

    return (
        <View style={[styles.root, { paddingTop: topInset + 28, paddingBottom: bottomInset + 20 }]}>
            <StatusBar style="dark" />
            <View style={styles.doneContent}>
                <View style={styles.doneIcon}>
                    <Ionicons name="checkmark" size={30} color={WHITE} />
                </View>
                <Text style={styles.doneTitle}>약속방을 만들었어요</Text>
                <Text style={styles.doneCaption}>초대 코드를 보내 친구들을 불러 보세요</Text>

                <View style={styles.roomCard}>
                    <View style={styles.roomCardTop}><Passenger tone="me" size={38} /></View>
                    <View style={styles.roomCardBody}>
                        <Text style={styles.roomName} numberOfLines={1}>
                            {room.name}
                        </Text>
                        <Text style={styles.roomMeta}>
                            {at ? `${formatMonthDay(at)} ${formatTime(at)}` : '약속 시각 미정'} · {room.memberCount}/{room.maxMembers}명 ·
                            방장
                        </Text>
                    </View>
                </View>
                <Text style={styles.codeLabel}>초대 코드</Text>
                <MotionPressable
                    style={({ pressed }) => [styles.codeBox, pressed && styles.pressed]}
                    onPress={copy}
                    accessibilityRole="button"
                    accessibilityLabel={`초대 코드 ${room.roomCode.split('').join(' ')}, 눌러서 복사`}
                >
                    {room.roomCode.split('').map((character, index) => (
                        <View key={index} style={styles.codeCell}><Text style={styles.codeText}>{character}</Text></View>
                    ))}
                </MotionPressable>
                <MotionPressable style={({ pressed }) => [styles.copyChip, pressed && styles.pressed]} onPress={copy} accessibilityRole="button">
                    <Ionicons name={copied ? 'checkmark' : 'copy-outline'} size={14} color={MINT_DEEP} />
                    <Text style={styles.copyText}>{copied ? '복사됨' : '복사'}</Text>
                </MotionPressable>
                <Text style={styles.codeHint}>초대 코드는 방장에게만 보여요. 최대 4명까지 들어올 수 있어요.</Text>

            </View>
            <View style={styles.doneActions}>
                <MotionPressable style={({ pressed }) => [styles.shareButton, pressed && styles.pressed]} onPress={share}>
                    <Ionicons name="share-outline" size={18} color={MINT_DEEP} />
                    <Text style={styles.shareText}>친구에게 공유</Text>
                </MotionPressable>
                <MotionPressable
                    style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
                    onPress={enter}
                    accessibilityRole="button"
                >
                    <Text style={styles.primaryText}>약속방으로 들어가기</Text>
                </MotionPressable>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    doneContent: { flex: 1, alignItems: 'center', paddingHorizontal: 20 },
    doneIcon: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', backgroundColor: MINT },
    doneTitle: { marginTop: 16, color: NAVY, fontSize: 24, fontWeight: '800', textAlign: 'center' },
    doneCaption: { marginTop: 6, color: SECONDARY, fontSize: 13.5, textAlign: 'center' },
    roomCard: { alignSelf: 'stretch', marginTop: 24, borderRadius: 20, borderWidth: 1, borderColor: '#EEEAF2', backgroundColor: WHITE, overflow: 'hidden' },
    roomCardTop: { height: 70, backgroundColor: '#F4F0F8', alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 6 },
    roomCardBody: { padding: 16 },
    codeCell: { flex: 1, minWidth: 0, height: 60, backgroundColor: WHITE, borderWidth: 1.5, borderColor: '#D9CCE4', borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
    roomName: { color: NAVY, fontSize: 17, fontWeight: '700' },
    roomMeta: { marginTop: 5, color: SECONDARY, fontSize: 13 },
    codeLabel: { marginTop: 22, marginBottom: 8, color: NAVY, fontSize: 13, fontWeight: '700', textAlign: 'center' },
    codeBox: { alignSelf: 'stretch', flexDirection: 'row', gap: 8 },
    codeText: { color: MINT_DEEP, fontSize: 26, fontWeight: '800', fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace' },
    copyChip: { height: 34, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 16, marginTop: 12, borderRadius: 17, backgroundColor: MINT_SOFT },
    copyText: { color: MINT_DEEP, fontSize: 12.5, fontWeight: '700' },
    codeHint: { marginTop: 8, color: SECONDARY, fontSize: 12, textAlign: 'center' },
    shareButton: { alignSelf: 'stretch', height: 52, borderRadius: 14, borderWidth: 1.5, borderColor: '#D9CCE4', backgroundColor: WHITE, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
    shareText: { color: MINT_DEEP, fontSize: 14.5, fontWeight: '700' },
    doneActions: { marginHorizontal: 20, gap: 10 },
    root: { flex: 1, backgroundColor: BG },
    header: { backgroundColor: BG, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 15 },
    backButton: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
    headerText: { color: NAVY, fontSize: 15, fontWeight: '600' },
    content: { padding: 20, paddingBottom: 40 },
    formCard: { gap: 0 },
    label: { fontSize: 13, fontWeight: '700', color: NAVY, marginBottom: 9 },
    labelRow: { flexDirection: 'row', justifyContent: 'space-between' },
    counter: { fontSize: 12, fontWeight: '600', color: '#A8A3B0' },
    optional: { fontSize: 13, fontWeight: '400', color: SECONDARY },
    inputFocused: { borderWidth: 1.5, borderColor: MINT_DEEP },
    inputError: { borderColor: RED },
    clearLink: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', marginTop: -8, marginBottom: 16 },
    clearText: { color: MINT_DEEP, fontSize: 12.5, fontWeight: '700' },
    hint: { color: SECONDARY, fontSize: 12, marginTop: -8, marginBottom: 16 },
    input: { backgroundColor: WHITE, borderRadius: 14, borderWidth: 1, borderColor: BORDER, height: 52, paddingHorizontal: 14, color: NAVY, fontSize: 16, marginBottom: 17 },
    selectBox: { borderRadius: 14, borderWidth: 1, borderColor: BORDER, backgroundColor: WHITE, height: 52, flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 14, marginBottom: 17 },
    selectText: { flex: 1, color: NAVY, fontSize: 16, fontWeight: '600' },
    placeholder: { color: '#A8A3B0', fontWeight: '400' },
    infoRow: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 16, backgroundColor: MINT_SOFT, borderRadius: 14, paddingVertical: 12, paddingHorizontal: 14 },
    infoText: { flex: 1, color: MINT_DEEP, fontSize: 13 },
    notice: { color: RED, fontSize: 12.5, fontWeight: '600', marginBottom: 12 },
    unknownBox: { backgroundColor: '#F8EAF0', borderRadius: 14, padding: 12, marginBottom: 12, gap: 10 },
    unknownText: { color: '#8C4C62', fontSize: 13, fontWeight: '600', lineHeight: 18 },
    unknownButton: { alignSelf: 'flex-start', backgroundColor: WHITE, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 9, borderWidth: 1, borderColor: BORDER },
    unknownButtonText: { color: MINT_DEEP, fontSize: 13.5, fontWeight: '700' },
    primaryButton: { backgroundColor: MINT_DEEP, height: 54, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
    primaryText: { color: WHITE, fontSize: 16, fontWeight: '700' },
    disabled: { backgroundColor: '#CFC6DA' },
    pressed: { opacity: 0.72 },
});
