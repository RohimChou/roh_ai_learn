// 全站的顏色規則: 藍 = 正, 橘 = 負, 灰 = 0。實際色碼在 style.css

const ZERO_BAND = 1.5;   // 灰色帶的半寬 (px), 要蓋得住線的粗細

/** 給連線用的 class */
export function signClass(value) {
    if (value === 0) return "zero";
    return value > 0 ? "positive" : "negative";
}

/**
 * 建立依高度變色的漸層: 0 的上方藍色、下方橘色、貼著 0 的一小條灰色
 * 這樣同一條線穿過 0 時會自己換色, 不用切成好幾段
 * @returns 可以直接給 stroke / fill 用的 url(#id)
 */
export function addSignGradient(svg, id, yScale) {
    // 漸層只涵蓋中間那條灰色帶, 超出的部分 SVG 會自動延伸頭尾的顏色
    svg.append("defs")
        .append("linearGradient")
        .attr("id", id)
        .attr("gradientUnits", "userSpaceOnUse")
        .attr("x1", 0)
        .attr("x2", 0)
        .attr("y1", yScale(0) - ZERO_BAND)
        .attr("y2", yScale(0) + ZERO_BAND)
        .selectAll("stop")
        .data([
            ["stop-positive", 0],
            ["stop-zero", 0],
            ["stop-zero", 1],
            ["stop-negative", 1],
        ])
        .join("stop")
        .attr("class", ([className]) => className)
        .attr("offset", ([, offset]) => offset);

    return `url(#${id})`;
}
