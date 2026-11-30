/**
 * 오디오 파일 타입 선언.
 * - 스플래시 효과음처럼 Metro `require()` 로 묶는 wav 파일용이에요.
 */
declare module '*.wav' {
    const asset: number;
    export default asset;
}
