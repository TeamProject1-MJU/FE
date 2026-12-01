import { useMemo } from 'react';
import { Animated, StyleSheet } from 'react-native';
import { Image } from 'expo-image';

/**
 * 스플래시 기차 칸이에요. 앱 아이콘 기차(밑판·지붕 테두리·창 반사·전조등)와 같은 디테일로 그려요.
 * TrainBlock 과 같은 48x40 자리를 써서, 스플래시 배치와 애니메이션은 그대로예요.
 * head 는 아이콘의 맨 앞 기차, car 는 같은 그림체의 객차(출입문·연결 칸 끝)예요.
 */

type Variant = 'head' | 'car';

type Props = {
    size?: number;
    /** 지붕 색이에요. 안쪽 지붕과 지붕 띠 색은 여기서 섞어 만들어요. */
    color: string;
    variant?: Variant;
};

function mix(hex: string, target: string, t: number) {
    const a = hex.replace('#', '');
    const b = target.replace('#', '');
    const ch = (s: string, i: number) => parseInt(s.slice(i, i + 2), 16);
    return `#${[0, 2, 4]
        .map(i => Math.round(ch(a, i) + (ch(b, i) - ch(a, i)) * t).toString(16).padStart(2, '0'))
        .join('')}`;
}

// 밑판·차체·지붕 테두리는 맨 앞 기차와 객차가 같아요.
const BODY = `<polygon points="6.85,23.97 31.26,38.05 31.26,36.28 6.85,22.20" fill="#C8BED2"/>
<polygon points="31.26,38.05 40.33,32.82 40.33,31.05 31.26,36.28" fill="#786E8C"/>
<polygon points="5.60,22.39 31.60,37.39 31.60,37.00 5.60,22.00" fill="#AAA0B4"/>
<polygon points="31.60,37.39 41.58,31.64 41.58,31.24 31.60,37.00" fill="#9B90AA"/>
<polygon points="5.60,22.00 31.60,37.00 31.60,24.76 5.60,9.76" fill="#FAFAFA"/>
<polygon points="31.60,37.00 41.58,31.24 41.58,19.01 31.60,24.76" fill="#E8E6EE"/>
<polygon points="5.60,22.00 31.60,37.00 31.60,35.22 5.60,20.22" fill="#D2D2DC"/>
<polygon points="31.60,37.00 41.58,31.24 41.58,29.07 31.60,34.83" fill="#D2C8D2"/>
<polygon points="5.60,12.33 31.60,27.33 31.60,27.13 5.60,12.13" fill="#C8BED2"/>
<polygon points="5.60,12.13 31.60,27.13 31.60,25.55 5.60,10.55" fill="BAND"/>
<polygon points="5.60,10.55 31.60,25.55 31.60,24.96 5.60,9.96" fill="#DCDCE6"/>
<polygon points="5.60,9.96 31.60,24.96 31.60,24.76 5.60,9.76" fill="#C8BED2"/>
<polygon points="31.60,25.55 41.58,19.80 41.58,19.40 31.60,25.16" fill="#F0F0FA"/>
<polygon points="31.60,25.16 41.58,19.40 41.58,19.20 31.60,24.96" fill="#DCDCE6"/>
<polygon points="31.60,24.96 41.58,19.20 41.58,19.01 31.60,24.76" fill="#C8BED2"/>`;

// 맨 앞 기차: 아이콘과 같은 창 3개, 앞 유리, 전조등이에요.
const HEAD_DETAIL = `<polygon points="7.88,18.32 13.13,21.34 13.13,17.59 7.88,14.57" fill="#C8D2E6"/>
<polygon points="8.68,15.03 9.93,15.75 7.88,17.00 7.88,15.42" fill="#E2E8F5"/>
<polygon points="15.58,22.76 20.82,25.78 20.82,22.03 15.58,19.01" fill="#C8D2E6"/>
<polygon points="16.38,19.47 17.63,20.19 15.58,21.44 15.58,19.86" fill="#E2E8F5"/>
<polygon points="23.28,27.20 28.52,30.22 28.52,26.47 23.28,23.45" fill="#C8D2E6"/>
<polygon points="24.07,23.91 25.33,24.63 23.28,25.88 23.28,24.30" fill="#E2E8F5"/>
<polygon points="33.77,30.29 38.56,27.53 38.56,23.78 33.77,26.54" fill="#BEC8DC"/>
<polygon points="34.57,26.08 35.59,25.49 33.77,29.11 33.77,27.72" fill="#D6DDEE"/>
<polygon points="32.97,33.51 34.45,32.66 34.45,31.08 32.97,31.93" fill="#D9B65C"/>
<polygon points="33.14,33.22 34.28,32.56 34.28,31.38 33.14,32.03" fill="#F6DA84"/>
<polygon points="38.73,30.19 40.21,29.34 40.21,27.76 38.73,28.61" fill="#D9B65C"/>
<polygon points="38.90,29.89 40.04,29.24 40.04,28.05 38.90,28.71" fill="#F6DA84"/>`;

// 객차: 출입문, 창 3개, 연결 칸 끝(문 창·꼬리등)이에요.
const CAR_DETAIL = `<polygon points="13.35,26.47 15.64,27.79 15.64,17.86 13.35,16.54" fill="#E6E3EC"/>
<polygon points="13.47,26.41 15.52,27.59 15.52,17.92 13.47,16.74" fill="#F3F2F6"/>
<polygon points="14.44,26.97 14.55,27.03 14.55,17.36 14.44,17.30" fill="#D6D2DE"/>
<polygon points="13.70,21.21 14.32,21.57 14.32,18.28 13.70,17.92" fill="#C8D2E6"/>
<polygon points="14.67,21.77 15.29,22.13 15.29,18.84 14.67,18.48" fill="#C8D2E6"/>
<polygon points="7.31,17.99 12.78,21.14 12.78,17.39 7.31,14.24" fill="#C8D2E6"/>
<polygon points="8.11,14.70 9.36,15.42 7.31,16.67 7.31,15.09" fill="#E2E8F5"/>
<polygon points="16.43,23.25 21.91,26.41 21.91,22.66 16.43,19.50" fill="#C8D2E6"/>
<polygon points="17.23,19.96 18.49,20.68 16.43,21.93 16.43,20.36" fill="#E2E8F5"/>
<polygon points="23.85,27.53 29.32,30.68 29.32,26.93 23.85,23.78" fill="#C8D2E6"/>
<polygon points="24.64,24.24 25.90,24.96 23.85,26.21 23.85,24.63" fill="#E2E8F5"/>
<polygon points="35.14,34.57 38.04,32.89 38.04,23.35 35.14,25.03" fill="#DEDAE5"/>
<polygon points="35.48,29.43 37.70,28.15 37.70,24.34 35.48,25.62" fill="#BEC8DC"/>
<polygon points="36.05,25.29 36.73,24.89 35.48,27.46 35.48,26.54" fill="#D6DDEE"/>
<polygon points="32.74,33.64 33.65,33.12 33.65,31.93 32.74,32.46" fill="#C9A0A8"/>
<polygon points="32.91,33.35 33.48,33.02 33.48,32.23 32.91,32.56" fill="#E8C4C8"/>
<polygon points="39.58,29.70 40.50,29.17 40.50,27.99 39.58,28.51" fill="#C9A0A8"/>
<polygon points="39.75,29.40 40.33,29.07 40.33,28.28 39.75,28.61" fill="#E8C4C8"/>`;

const ROOF = (roof: string, roofInner: string) => `<polygon points="5.60,9.76 31.60,24.76 41.58,19.01 15.58,4.01" fill="${roof}"/>
<polygon points="8.57,9.76 31.60,23.05 38.61,19.01 15.58,5.72" fill="${roofInner}"/>
<polyline points="5.60,9.76 31.60,24.76 41.58,19.01" fill="none" stroke="#FFFFFF" stroke-width="0.4" opacity="0.6"/>`;

export function splashTrainSvg(color: string, variant: Variant, size: number) {
    const height = (size * 40) / 48;
    const roof = color;
    const roofInner = mix(color, '#FFFFFF', 0.2);
    const band = mix(color, '#D2D2DC', 0.5);
    const body = `${BODY.replace('BAND', band)}
${variant === 'head' ? HEAD_DETAIL : CAR_DETAIL}
${ROOF(roof, roofInner)}`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 40" width="${size}" height="${height}">
<polygon points="5.03,24.76 32.74,40.75 42.49,35.12 14.78,19.14" fill="#3E2558" opacity="0.09"/>
${body}
</svg>`;
}

export default function SplashTrain({ size = 48, color, variant = 'car' }: Props) {
    const height = (size * 40) / 48;
    const uri = useMemo(
        () => `data:image/svg+xml;utf8,${encodeURIComponent(splashTrainSvg(color, variant, size))}`,
        [color, variant, size],
    );

    return <Image source={{ uri }} style={{ width: size, height }} contentFit="contain" accessible={false} />;
}

// 맨 앞 칸 전조등 빛이에요. 같은 48x40 좌표에서 차 앞(오른쪽 아래)으로 넘쳐 나가서, 따로 큰 상자에 그려요.
const LIGHT_BOX = { x: 27, y: 22, w: 32, h: 27 };
const LIGHT_COLOR = '#FFE39A';
const HEADLIGHTS = [
    [33.71, 32.3],
    [39.47, 28.97],
] as const;

const glowGradient = (id: string, core: number, mid: number) =>
    `<radialGradient id="${id}"><stop offset="0" stop-color="#FFF6D6" stop-opacity="${core}"/>` +
    `<stop offset="0.4" stop-color="${LIGHT_COLOR}" stop-opacity="${mid}"/><stop offset="1" stop-color="${LIGHT_COLOR}" stop-opacity="0"/></radialGradient>`;

const glows = (id: string, r: number) => HEADLIGHTS.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#${id})"/>`).join('');

// 앞으로 비추는 부드러운 빛 원뿔과 전조등 번짐이에요.
const BEAM_BODY =
    `<defs><linearGradient id="b" gradientUnits="userSpaceOnUse" x1="36.56" y1="30.65" x2="51.39" y2="44.47">` +
    `<stop offset="0" stop-color="${LIGHT_COLOR}" stop-opacity="0.8"/><stop offset="0.55" stop-color="${LIGHT_COLOR}" stop-opacity="0.3"/>` +
    `<stop offset="1" stop-color="${LIGHT_COLOR}" stop-opacity="0"/></linearGradient>${glowGradient('g', 0.9, 0.6)}</defs>` +
    `<polygon points="32.97,33.51 40.21,29.34 40.21,27.76 58.12,40.59 44.72,48.32" fill="url(#b)"/>${glows('g', 3.4)}`;

// 도착할 때 한 번 반짝이는 큰 번짐과 네 갈래 별이에요.
const star = (x: number, y: number) => {
    const [r, w] = [3.4, 0.35];
    const pts = [[x, y - r], [x + w, y - w], [x + r * 0.8, y], [x + w, y + w], [x, y + r], [x - w, y + w], [x - r * 0.8, y], [x - w, y - w]];
    return `<polygon points="${pts.map(([px, py]) => `${px.toFixed(2)},${py.toFixed(2)}`).join(' ')}" fill="#FFFBEA"/>`;
};
const FLASH_BODY = `<defs>${glowGradient('f', 1, 0.7)}</defs>${glows('f', 5.4)}${HEADLIGHTS.map(([x, y]) => star(x, y)).join('')}`;

const lightUri = (body: string) =>
    `data:image/svg+xml;utf8,${encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${LIGHT_BOX.x} ${LIGHT_BOX.y} ${LIGHT_BOX.w} ${LIGHT_BOX.h}">${body}</svg>`,
    )}`;
const BEAM_URI = lightUri(BEAM_BODY);
const FLASH_URI = lightUri(FLASH_BODY);

type AnimatedOpacity = Animated.Value | Animated.AnimatedInterpolation<number> | Animated.AnimatedAddition<number>;

type HeadlightProps = {
    size?: number;
    /** 원뿔 빛 밝기(0~1)예요. */
    beam: AnimatedOpacity;
    /** 도착 반짝임 밝기(0~1)예요. */
    flash: AnimatedOpacity;
};

/** 맨 앞 칸(SplashTrain head) 위에 겹쳐 그리는 전조등 빛이에요. 차와 같은 Animated.View 안에 두면 같이 움직여요. */
export function SplashHeadlight({ size = 48, beam, flash }: HeadlightProps) {
    const k = size / 48;
    const box = { left: LIGHT_BOX.x * k, top: LIGHT_BOX.y * k, width: LIGHT_BOX.w * k, height: LIGHT_BOX.h * k };
    const image = { width: box.width, height: box.height };
    return (
        <>
            <Animated.View pointerEvents="none" style={[styles.light, box, { opacity: beam }]}>
                <Image source={{ uri: BEAM_URI }} style={image} contentFit="contain" accessible={false} />
            </Animated.View>
            <Animated.View pointerEvents="none" style={[styles.light, box, { opacity: flash }]}>
                <Image source={{ uri: FLASH_URI }} style={image} contentFit="contain" accessible={false} />
            </Animated.View>
        </>
    );
}

const styles = StyleSheet.create({
    light: { position: 'absolute' },
});
