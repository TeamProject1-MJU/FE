import { Easing, FadeInDown, LinearTransition } from 'react-native-reanimated';

/** 등장·레이아웃 모션은 150–250ms 안에 끝내요. */
export const ENTER_MS = 200;
export const STAGGER_MS = 40;
export const STAGGER_CAP_MS = 200;

export function enterDelay(index: number) {
    return Math.min(Math.max(index, 0) * STAGGER_MS, STAGGER_CAP_MS);
}

/**
 * 짧은 페이드 + 작은 세로 이동. distance 0 이면 페이드만 해요.
 * Easing.ease 는 웹 레이아웃 애니메이션이 이름으로 알아듣는 곡선이에요.
 */
export function enterTransition(index = 0, distance = 8, duration = ENTER_MS) {
    return FadeInDown.duration(duration)
        .delay(enterDelay(index))
        .easing(Easing.ease)
        .withInitialValues({ opacity: 0, translateY: distance });
}

/** 표 수·확정 띠처럼 자리만 바뀔 때 쓰는 짧은 레이아웃 전환이에요. */
export const motionLayout = LinearTransition.duration(ENTER_MS);
