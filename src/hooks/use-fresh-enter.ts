import { useState } from 'react';

/** 이보다 많이 한 번에 생기면 기존 목록을 다시 그린 것으로 보고 등장 모션을 건너뛰어요. */
const BULK_LIMIT = 2;

/**
 * 긴 채팅 기록처럼 이미 있던 항목은 애니메이션하지 않아요.
 * 준비가 끝난 뒤 새로 생긴 id(한두 개)만 돌려주고, 임시 메시지가 서버 id로 바뀐 교체는 빼요.
 */
export function useFreshEnter(ids: readonly string[], enabled: boolean) {
    const signature = enabled ? ids.join('\u0000') : null;
    const [state, setState] = useState<{ signature: string | null; fresh: ReadonlySet<string> }>({
        signature: null,
        fresh: new Set(),
    });

    if (signature !== null && signature !== state.signature) {
        const nextIds = signature === '' ? [] : signature.split('\u0000');
        const previous = state.signature === null
            ? null
            : new Set(state.signature === '' ? [] : state.signature.split('\u0000'));
        let fresh = state.fresh;
        if (previous) {
            const added = nextIds.filter(id => !previous.has(id));
            let removed = 0;
            for (const id of previous) {
                if (!nextIds.includes(id)) removed += 1;
            }
            if (added.length > 0 && added.length <= BULK_LIMIT) {
                const extras = added.slice(Math.min(added.length, removed));
                if (extras.length > 0) {
                    const nextFresh = new Set(state.fresh);
                    for (const id of extras) nextFresh.add(id);
                    fresh = nextFresh;
                }
            }
        }
        setState({ signature, fresh });
    }

    return state.fresh;
}
