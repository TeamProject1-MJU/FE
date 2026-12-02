import { useEffect, useRef, useState } from 'react';
import { router } from 'expo-router';
import { ActivityIndicator, Platform, StyleSheet, View } from 'react-native';
import { MotionPressable } from '@/components/motion/motion-pressable';
import { Text, TextInput } from '@/components/app-text';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';

import { playSound } from '@/components/sound/play-sound';
import { formatAppointmentParam } from '@/constants/home-mock';
import { useMock as isMockMode } from '@/services/api/config';
import { ApiError, isAuthError } from '@/services/api/errors';
import { getMockRoom, isValidRoomCode, joinRoom, normalizeRoomCode } from '@/services/room';
import { RoomError, type RoomErrorCode } from '@/types/room';

const NAVY = '#25212D';
const MINT = '#5C3F78';
const SECONDARY = '#83808B';
const BORDER = '#E8E4ED';
const WHITE = '#ffffff';
const BG = '#F7F5FA';
const RED = '#C64F65';
const CODE_LENGTH = 6;

/**
 * 약속방 입장 (#42·#44, 상세설계서 그림 27, API 명세 7.2 POST /rooms/join)
 *
 * 서버 입력은 앞뒤 공백을 빼고 대문자로 정리한 뒤 6자리 영문·숫자인지 검사해요.
 * mock 초대 코드
 * - A3K9PZ: 진행 중 방 입장, CFM7Q2: 약속역 확정된 방 입장
 * - FULL44: 정원 초과, BUSY99: 처리 중(다시 시도하면 입장), K7Q2MX: 이미 참여 중인 방
 * - 그 밖: 없는 코드
 */
export default function JoinRoomScreen() {
    const insets = useSafeAreaInsets();
    const inputRef = useRef<TextInput>(null);
    const [code, setCode] = useState('');
    const [error, setError] = useState<{ code: RoomErrorCode | 'UNKNOWN'; message: string; roomId?: string } | null>(null);
    const [joining, setJoining] = useState(false);
    const submitting = useRef(false);
    const mounted = useRef(true);
    useEffect(() => {
        mounted.current = true;
        return () => { mounted.current = false; };
    }, []);

    const goBack = () => (router.canGoBack() ? router.back() : router.replace('/rooms'));
    const formatOk = isValidRoomCode(code);
    // 서버 모드는 넘친 글자를 잘라 다른 방 코드로 만들지 않아요. 대신 넘쳤다고 알려서 멈춘 것처럼 보이지 않게 해요.
    const tooLong = code.length > CODE_LENGTH;
    const ready = formatOk && !joining;

    const enterRoom = (roomId: string) => {
        const room = getMockRoom(roomId);
        router.replace({
            pathname: '/rooms/[roomId]',
            params: {
                roomId,
                roomName: room?.name ?? '',
                appointmentAt: room?.appointmentAt ? formatAppointmentParam(new Date(room.appointmentAt)) : '',
                maxMembers: String(room?.maxMembers ?? 4),
            },
        });
    };

    const join = async () => {
        if (!ready || submitting.current) return;
        submitting.current = true;
        let succeeded = false;
        setJoining(true);
        setError(null);
        try {
            const { roomId } = await joinRoom(code);
            succeeded = true;
            if (mounted.current) {
                playSound('tick');
                enterRoom(roomId);
            }
        } catch (caught) {
            if (!mounted.current || caught instanceof ApiError && (isAuthError(caught) || caught.code.startsWith('TOKEN_'))) return;
            // 409(이미 참여·정원 초과·처리 중)도 성공으로 바꾸지 않고 안내만 합니다.
            setError(
                caught instanceof RoomError
                    ? { code: caught.code, message: caught.message, roomId: caught.roomId }
                    : { code: 'UNKNOWN', message: '입장하지 못했어요. 인터넷 연결을 확인한 뒤 다시 시도해 주세요.' },
            );
        } finally {
            if (!succeeded) submitting.current = false;
            if (mounted.current) setJoining(false);
        }
    };

    return (
        <View style={styles.root}>
            <StatusBar style="dark" />
            <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
                <MotionPressable onPress={goBack} style={styles.backButton} accessibilityLabel="뒤로 가기">
                    <Ionicons name="chevron-back" size={25} color={NAVY} />
                </MotionPressable>
                <Text style={styles.headerText}>약속방 입장</Text>
                <View style={styles.backButton} />
            </View>

            <View style={styles.content}>
                <View style={styles.hero}>
                    <View style={styles.heroIcon}>
                        <Ionicons name="people" size={26} color={WHITE} />
                    </View>
                    <Text style={styles.title}>친구들의 약속방에{'\n'}참여해 보세요</Text>
                    <Text style={styles.caption}>공유받은 6자리 초대 코드를 입력하면 돼요</Text>
                </View>

                {/* ❹ 초대 코드 입력 */}
                <Text style={styles.label}>초대 코드</Text>
                <View style={styles.codeRow}>
                    {Array.from({ length: CODE_LENGTH }, (_, index) => (
                        <View
                            key={index}
                            style={[
                                styles.codeBox,
                                !!code[index] && styles.codeBoxFilled,
                                index === code.length && styles.codeBoxActive,
                                (!!error || tooLong) && styles.codeBoxError,
                            ]}
                        >
                            <Text style={styles.codeChar}>{code[index] ?? ''}</Text>
                        </View>
                    ))}
                    <TextInput
                        ref={inputRef}
                        style={styles.hiddenInput}
                        value={code}
                        onChangeText={value => {
                            const normalized = normalizeRoomCode(value);
                            setCode(isMockMode() ? normalized.replace(/[^A-Z0-9]/g, '').slice(0, CODE_LENGTH) : normalized);
                            setError(null);
                        }}
                        autoCapitalize="characters"
                        autoCorrect={false}
                        maxLength={isMockMode() ? CODE_LENGTH : undefined}
                        editable={!joining}
                        autoFocus
                        returnKeyType="done"
                        onSubmitEditing={join}
                        caretHidden
                        selectionColor="transparent"
                        accessibilityLabel="초대 코드"
                    />
                </View>
                {error || tooLong ? (
                    <View style={styles.errorRow} accessibilityLiveRegion="polite">
                        <Ionicons name="alert-circle" size={15} color={RED} />
                        <Text style={styles.error}>{error ? error.message : `${CODE_LENGTH}자를 넘었어요. 넘친 글자를 지워 주세요`}</Text>
                    </View>
                ) : (
                    <Text style={styles.help}>
                        {code.length === 0 || !formatOk ? '영문과 숫자 6자리예요' : `${code.length}/${CODE_LENGTH}자 입력`}
                    </Text>
                )}

                <MotionPressable
                    style={({ pressed }) => [styles.primaryButton, !ready && styles.primaryDisabled, pressed && styles.pressed]}
                    onPress={join}
                    disabled={!ready}
                    accessibilityRole="button"
                >
                    {joining ? (
                        <ActivityIndicator color={WHITE} />
                    ) : (
                        <Text style={styles.primaryText}>
                            {error?.code === 'ROOM_BUSY' || error?.code === 'UNKNOWN' ? '다시 시도' : '입장하기'}
                        </Text>
                    )}
                </MotionPressable>

                {error?.code === 'ALREADY_JOINED' && (
                    <MotionPressable
                        style={[styles.outlineButton, { marginTop: 12 }]}
                        onPress={() => error.roomId ? enterRoom(error.roomId) : router.replace('/rooms')}
                        accessibilityRole="button"
                    >
                        <Text style={styles.outlineText}>{error.roomId ? '참여 중인 방으로 가기' : '참여 중인 방 목록 보기'}</Text>
                    </MotionPressable>
                )}

                <View style={styles.dividerRow}>
                    <View style={styles.divider} />
                    <Text style={styles.dividerText}>또는</Text>
                    <View style={styles.divider} />
                </View>

                {/* ❺ 새 약속방 만들기 */}
                <MotionPressable
                    style={({ pressed }) => [styles.outlineButton, pressed && styles.pressed]}
                    onPress={() => router.replace('/rooms/new')}
                    accessibilityRole="button"
                >
                    <Ionicons name="add" size={20} color={MINT} />
                    <Text style={styles.outlineText}>새 약속방 만들기</Text>
                </MotionPressable>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    root: { flex: 1, backgroundColor: BG },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 12 },
    backButton: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
    headerText: { color: NAVY, fontSize: 15, fontWeight: '600' },
    content: { paddingHorizontal: 20, paddingTop: 16 },
    hero: { alignItems: 'center', marginBottom: 30 },
    heroIcon: { width: 58, height: 58, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: MINT },
    title: { marginTop: 16, color: NAVY, fontSize: 24, fontWeight: '800', letterSpacing: -0.5, lineHeight: 32, textAlign: 'center' },
    caption: { marginTop: 8, color: SECONDARY, fontSize: 13.5, textAlign: 'center' },
    label: { color: NAVY, fontSize: 13, fontWeight: '700', marginBottom: 10 },
    codeRow: { flexDirection: 'row', gap: 8 },
    codeBox: { flex: 1, height: 56, borderRadius: 14, borderWidth: 1.5, borderColor: BORDER, backgroundColor: WHITE, alignItems: 'center', justifyContent: 'center' },
    codeBoxFilled: { borderColor: '#D9CCE4' },
    codeBoxActive: { borderColor: MINT },
    codeBoxError: { borderColor: RED },
    codeChar: { color: NAVY, fontSize: 24, fontWeight: '800', fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace' },
    // 6칸 위를 덮는 실제 입력창. iOS 는 opacity 0 인 뷰를 터치하지 못하므로 글자만 투명하게 둡니다.
    hiddenInput: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, color: 'transparent', backgroundColor: 'transparent', fontSize: 1 },
    errorRow: { marginTop: 9, flexDirection: 'row', alignItems: 'center', gap: 5 },
    error: { flex: 1, color: RED, fontSize: 12.5, fontWeight: '600' },
    help: { marginTop: 9, color: SECONDARY, fontSize: 12.5, fontWeight: '600' },
    primaryButton: { marginTop: 16, height: 54, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: MINT },
    primaryDisabled: { backgroundColor: '#CFC6DA' },
    primaryText: { color: WHITE, fontSize: 16, fontWeight: '700' },
    dividerRow: { marginVertical: 22, flexDirection: 'row', alignItems: 'center', gap: 10 },
    divider: { flex: 1, height: 1, backgroundColor: '#EAE6EF' },
    dividerText: { color: '#A8A3B0', fontSize: 12.5 },
    outlineButton: { height: 50, borderRadius: 14, borderWidth: 1, borderColor: '#D9CCE4', backgroundColor: WHITE, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
    outlineText: { color: MINT, fontSize: 15, fontWeight: '700' },
    pressed: { opacity: 0.72 },
});