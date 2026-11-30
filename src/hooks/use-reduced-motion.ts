import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

/**
 * 시스템 "동작 줄이기" 설정이에요.
 * Reanimated 값은 앱이 켜질 때 바로 읽고, 도중에 바뀌면 AccessibilityInfo 로 따라가요.
 */
export function usePrefersReducedMotion() {
    const atLaunch = useReducedMotion();
    const [reduced, setReduced] = useState(atLaunch);

    useEffect(() => {
        let alive = true;
        AccessibilityInfo.isReduceMotionEnabled()
            .then(value => {
                if (alive) setReduced(value);
            })
            .catch(() => {});
        const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
        return () => {
            alive = false;
            subscription.remove();
        };
    }, []);

    return reduced;
}
