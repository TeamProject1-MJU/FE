import { useMemo } from 'react';
import { type ViewProps } from 'react-native';
import Animated from 'react-native-reanimated';

import { enterTransition, motionLayout } from '@/components/motion/enter-transition';
import { usePrefersReducedMotion } from '@/hooks/use-reduced-motion';

type Props = ViewProps & {
    /** 처음 나타날 때도 짧게 떠오르게 해요. */
    enter?: boolean;
    enterIndex?: number;
    enterDistance?: number;
    enterDuration?: number;
};

/** 크기·위치가 바뀔 때 순간 이동 대신 짧게 이어 붙여요. */
export function MotionView({
    enter = false,
    enterIndex = 0,
    enterDistance = 8,
    enterDuration = 200,
    ...props
}: Props) {
    const reduced = usePrefersReducedMotion();
    const entering = useMemo(
        () => (enter && !reduced ? enterTransition(enterIndex, enterDistance, enterDuration) : undefined),
        [enter, reduced, enterIndex, enterDistance, enterDuration],
    );
    return <Animated.View {...props} entering={entering} layout={reduced ? undefined : motionLayout} />;
}
