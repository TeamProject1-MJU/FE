import { forwardRef, useMemo, useState } from 'react';
import {
    Pressable,
    StyleSheet,
    type PressableProps,
    type StyleProp,
    type View,
    type ViewStyle,
} from 'react-native';
import type { PressableStateCallbackType } from 'react-native';
import Animated, {
    useAnimatedStyle,
    useSharedValue,
    withSpring,
    type WithSpringConfig,
} from 'react-native-reanimated';

import { enterTransition } from '@/components/motion/enter-transition';
import { usePrefersReducedMotion } from '@/hooks/use-reduced-motion';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

const PRESS_IN: WithSpringConfig = {
    damping: 22,
    stiffness: 520,
    mass: 0.4,
    overshootClamping: true,
};

const PRESS_OUT: WithSpringConfig = {
    damping: 18,
    stiffness: 320,
    mass: 0.45,
};

export type EnterOptions = {
    index?: number;
    distance?: number;
    duration?: number;
};

export type MotionPressableProps = PressableProps & {
    /** 배경을 누르는 닫기 영역처럼 크기 피드백이 필요 없으면 false. */
    feedback?: boolean;
    /** 이 버튼 자체가 새로 나타날 때. 절대 위치 버튼은 감싸지 않고 여기로 등장해요. */
    enter?: boolean | EnterOptions;
};

function styleOpacity(style: StyleProp<ViewStyle>) {
    const flat = StyleSheet.flatten(style);
    return typeof flat?.opacity === 'number' ? flat.opacity : undefined;
}

const MotionPressableActive = forwardRef<View, MotionPressableProps>(function MotionPressableActive(
    {
        style,
        disabled,
        accessibilityState,
        onPressIn,
        onPressOut,
        enter,
        ...rest
    },
    ref,
) {
    const reduced = usePrefersReducedMotion();
    const blocked = !!disabled || accessibilityState?.disabled === true;
    const animate = !reduced && !blocked;
    const progress = useSharedValue(0);
    const [pressed, setPressed] = useState(false);

    const scaleStyle = useAnimatedStyle(() => ({
        transform: [{ scale: 1 - progress.value * 0.03 }],
    }));
    const opacityStyle = useAnimatedStyle(() => ({
        opacity: 1 - progress.value * 0.08,
    }));

    const enterEnabled = !!enter;
    const enterIndex = typeof enter === 'object' ? enter.index ?? 0 : 0;
    const enterDistance = typeof enter === 'object' ? enter.distance ?? 8 : 8;
    const enterDuration = typeof enter === 'object' ? enter.duration ?? 200 : 200;
    const entering = useMemo(
        () => (enterEnabled && !reduced ? enterTransition(enterIndex, enterDistance, enterDuration) : undefined),
        [enterEnabled, reduced, enterIndex, enterDistance, enterDuration],
    );

    const resolve = (isPressed: boolean) => (typeof style === 'function' ? style({ pressed: isPressed, hovered: false } as PressableStateCallbackType) : style);
    const locksOpacity = styleOpacity(resolve(false)) != null;
    const visual = resolve(pressed);

    return (
        <AnimatedPressable
            ref={ref}
            {...rest}
            disabled={disabled}
            accessibilityState={accessibilityState}
            entering={entering}
            onPressIn={event => {
                setPressed(true);
                if (animate) progress.value = withSpring(1, PRESS_IN);
                onPressIn?.(event);
            }}
            onPressOut={event => {
                setPressed(false);
                if (animate) progress.value = withSpring(0, PRESS_OUT);
                onPressOut?.(event);
            }}
            style={[visual, animate ? scaleStyle : null, animate && !locksOpacity ? opacityStyle : null]}
        />
    );
});

/**
 * 버튼·카드 공통 눌림. 스케일 0.97과 약한 투명도가 스프링으로 돌아와요.
 * 접근성 props와 style 함수(pressed 배경색)는 그대로 전달해요.
 * 동작 줄이기가 켜져 있으면 스프링은 건너뛰고 기존 pressed 스타일만 남겨요.
 */
export const MotionPressable = forwardRef<View, MotionPressableProps>(function MotionPressable(props, ref) {
    const { feedback = true, enter, ...rest } = props;
    if (!feedback) return <Pressable ref={ref} {...rest} />;
    return <MotionPressableActive ref={ref} enter={enter} {...rest} />;
});
