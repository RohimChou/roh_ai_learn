// 最下面的圖例: 只有「線的粗細」這一項會變, 因為指著 x 時, neuron 送出去的線改看貢獻

export function createLegendView(thicknessElement, { hasHidden }) {
    const hoverText = hasHidden ? "x 出來的線越粗，weight 越大；其他的線越粗，貢獻越大" : "線越粗，貢獻越大";

    return {
        render({ sample }) {
            thicknessElement.textContent =
                sample === null ? "線越粗，weight 越大" : hoverText;
        },
    };
}
