import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';

const splashSound = require('@/assets/sounds/splash.wav') as number;

/** 재생이 끝난 뒤 플레이어를 해제하는 여유 시간이에요. */
const RELEASE_AFTER_MS = 2500;

/**
 * 스플래시 애니메이션이 시작될 때 효과음을 한 번 재생해요.
 * 웹 자동재생 차단이나 네이티브 오류는 화면이 깨지지 않게 삼켜요.
 */
export function playSplashSound() {
    void playOnce().catch(() => {});
}

async function playOnce() {
    await setAudioModeAsync({
        playsInSilentMode: false,
        interruptionMode: 'mixWithOthers',
        shouldPlayInBackground: false,
    });
    const player = createAudioPlayer(splashSound);
    try {
        player.play();
    } catch (error) {
        try {
            player.release();
        } catch {
            // 해제 실패도 화면을 막지 않아요.
        }
        throw error;
    }
    setTimeout(() => {
        try {
            player.release();
        } catch {
            // 해제 실패도 화면을 막지 않아요.
        }
    }, RELEASE_AFTER_MS);
}
