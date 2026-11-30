import { useMemo, type ReactNode } from 'react';
import { View, type StyleProp, type ViewProps, type ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';

import { enterTransition } from '@/components/motion/enter-transition';
import { usePrefersReducedMotion } from '@/hooks/use-reduced-motion';

type Props = ViewProps & {
    children?: ReactNode;
    /** 목록에서 몇 번째인지. 전체 지연은 200ms를 넘지 않아요. */
    index?: number;
    /** false면 그냥 View예요. 이미 있던 채팅처럼 다시 그릴 때 써요. */
    active?: boolean;
    /** 시작 위치(px). 0이면 페이드만 해요. */
    distance?: number;
    duration?: number;
    style?: StyleProp<ViewStyle>;
};

/** 새로 생기는 카드·목록·배너·시트가 짧게 떠오르며 나타나요. */
export function EnterView({
    children,
    index = 0,
    active = true,
    distance = 8,
    duration = 200,
    ...rest
}: Props) {
    const reduced = usePrefersReducedMotion();
    const entering = useMemo(
        () => (active && !reduced ? enterTransition(index, distance, duration) : undefined),
        [active, reduced, index, distance, duration],
    );

    if (!entering) return <View {...rest}>{children}</View>;
    return (
        <Animated.View {...rest} entering={entering}>
            {children}
        </Animated.View>
    );
}
