import { AccessibilityInfo } from 'react-native';
import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';

const SOUNDS = {
    splash: require('@/assets/sounds/splash.wav') as number,
    success: require('@/assets/sounds/success.wav') as number,
    wrong: require('@/assets/sounds/wrong.wav') as number,
    done: require('@/assets/sounds/done.wav') as number,
    tick: require('@/assets/sounds/tick.wav') as number,
} as const;

export type SoundName = keyof typeof SOUNDS;

type Player = ReturnType<typeof createAudioPlayer>;

let current: Player | null = null;
let preparing: { name: SoundName; promise: Promise<Player | null> } | null = null;

/**
 * 짧은 효과음을 한 번 재생해요.
 * 무음 모드와 '움직임 줄이기'에서는 나지 않고, 웹 자동재생 차단 등은 화면이 깨지지 않게 삼켜요.
 * 플레이어는 모듈에 남겨 화면이 사라져도 소리가 끝까지 나요. 다음 소리를 재생할 때만 이전 플레이어를 해제해요.
 */
export function playSound(name: SoundName) {
    void playOnce(name, true).catch(() => {});
}

/**
 * 재생 직전 지연을 줄이려고 오디오 세션과 플레이어를 미리 준비해요.
 * 스플래시처럼 애니메이션과 같이 맞춰야 할 때 써요.
 */
export function primeSound(name: SoundName) {
    void prepare(name).catch(() => {});
}

/**
 * 이미 움직임 줄이기를 확인한 뒤, 미리 준비한 소리를 바로 재생해요.
 */
export function playPrimedSound(name: SoundName) {
    void playOnce(name, false).catch(() => {});
}

/**
 * 아직 재생하지 않은 준비 중인 플레이어만 버려요.
 * 이미 재생 중인 소리는 화면이 사라져도 끝까지 남겨 둬요.
 */
export function discardUnusedSound(name: SoundName) {
    if (current) return;
    if (preparing?.name !== name) return;
    const pending = preparing;
    preparing = null;
    void pending.promise.then(player => {
        try {
            player?.release();
        } catch {
            // 해제 실패도 화면을 막지 않아요.
        }
    }).catch(() => {});
}

async function prepare(name: SoundName) {
    if (preparing?.name === name) return preparing.promise;

    const promise = (async () => {
        await setAudioModeAsync({
            playsInSilentMode: false,
            interruptionMode: 'mixWithOthers',
            shouldPlayInBackground: false,
        });
        return createAudioPlayer(SOUNDS[name]);
    })();

    preparing = { name, promise };
    try {
        return await promise;
    } catch (error) {
        if (preparing?.promise === promise) preparing = null;
        throw error;
    }
}

async function playOnce(name: SoundName, checkReduceMotion: boolean) {
    if (checkReduceMotion) {
        const reduced = await (AccessibilityInfo.isReduceMotionEnabled?.() ?? Promise.resolve(false)).catch(() => false);
        if (reduced) {
            discardUnusedSound(name);
            return;
        }
    }

    const player = await prepare(name);
    if (!player) return;
    if (preparing?.name === name) preparing = null;

    if (current && current !== player) {
        try {
            current.release();
        } catch {
            // 이전 플레이어 해제 실패도 화면을 막지 않아요.
        }
    }

    current = player;
    try {
        player.play();
    } catch (error) {
        try {
            player.release();
        } catch {
            // 해제 실패도 화면을 막지 않아요.
        }
        if (current === player) current = null;
        throw error;
    }
}
