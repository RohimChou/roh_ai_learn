// 播放器: 只負責「每隔多久往前一格」, 不知道畫面長什麼樣子

export function createPlayer({ onTick, onPlayingChange }) {
    let timerId = null;
    let framesPerSecond = 20;

    function start() {
        timerId = setInterval(onTick, 1000 / framesPerSecond);
    }

    function pause() {
        clearInterval(timerId);
        timerId = null;
        onPlayingChange(false);
    }

    function play() {
        // 先清掉舊的 timer, 避免連按兩次變成兩倍速
        clearInterval(timerId);
        start();
        onPlayingChange(true);
    }

    return {
        play,
        pause,
        /** 播放中換速度, 要重開 timer 才會生效 */
        setSpeed(newFramesPerSecond) {
            framesPerSecond = newFramesPerSecond;
            if (timerId !== null) {
                clearInterval(timerId);
                start();
            }
        },
    };
}
