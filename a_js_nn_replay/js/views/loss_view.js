// 下圖: 每個 epoch 的 MSE, 也當時間軸用
import * as d3 from "d3";
import { isTallStage } from "../scales.js";

const WIDE_SIZE = { WIDTH: 1400, HEIGHT: 110 };   // 平常: 橫跨整頁
const HALF_SIZE = { WIDTH: 720, HEIGHT: 200 };    // 左圖拉高時: 放在右圖下面, 只有半頁寬
const MARGIN = { top: 10, right: 20, bottom: 24, left: 76 };   // 左邊要放得下 0.000001

export function createLossView(container, trainingHistory, { onSeek }) {
    const { frames, columnNames } = trainingHistory;
    const { WIDTH, HEIGHT } = isTallStage(columnNames) ? HALF_SIZE : WIDE_SIZE;
    const epochs = frames.map((frame) => frame.epoch);   // 可能跳著存, 例: 0, 1, 2, 10, 20

    // log 刻度不能有 0, 完美擬合 (MSE = 0) 時用很小的數代替
    const lossOf = (frame) => Math.max(frame.loss, 1e-6);

    const xScale = d3.scaleLinear([0, d3.max(epochs)], [MARGIN.left, WIDTH - MARGIN.right]).clamp(true);
    const yScale = d3.scaleLog(d3.extent(frames, lossOf), [HEIGHT - MARGIN.bottom, MARGIN.top]).nice();

    const svg = d3.select(container).append("svg").attr("viewBox", [0, 0, WIDTH, HEIGHT]);

    // 只標 0.1、1、10 這種整數次方, log 刻度的其他數字太擠
    const powersOfTen = yScale.ticks().filter((value) => Number.isInteger(Math.round(Math.log10(value) * 1e6) / 1e6));
    // MSE 跨很多次方時 (例: 10 → 0.000001) 隔幾個才標一個, 最多標 5 個, 才不會疊在一起
    const tickStep = Math.ceil(powersOfTen.length / 5);
    svg.append("g")
        .attr("class", "axis")
        .attr("transform", `translate(${MARGIN.left}, 0)`)
        .call(
            d3
                .axisLeft(yScale)
                .tickValues(powersOfTen.filter((_, index) => index % tickStep === 0))
                .tickFormat((value) => (value > 1000000 ? value.toExponential(0) : String(value)))   // 太大的數字放不下, 例: 1e+8
                .tickSize(-(WIDTH - MARGIN.left - MARGIN.right))
                .tickPadding(8)
        );
    svg.append("g")
        .attr("class", "axis")
        .attr("transform", `translate(0, ${HEIGHT - MARGIN.bottom})`)
        .call(d3.axisBottom(xScale).ticks(WIDTH / 140).tickSize(0).tickPadding(8));

    svg.append("path")
        .attr("class", "loss-line")
        .attr("d", d3.line((frame) => xScale(frame.epoch), (frame) => yScale(lossOf(frame)))(frames));

    const crosshair = svg.append("line").attr("class", "crosshair").attr("y1", MARGIN.top).attr("y2", HEIGHT - MARGIN.bottom);
    const marker = svg.append("circle").attr("class", "marker").attr("r", 6);

    // 點一下或按著拖曳, 都跳到離那個 epoch 最近的一格
    svg.on("pointerdown pointermove", (event) => {
        if (event.buttons === 0) return;
        onSeek(d3.bisectCenter(epochs, xScale.invert(d3.pointer(event, svg.node())[0])));
    });

    return {
        render({ frame }) {
            crosshair.attr("x1", xScale(frame.epoch)).attr("x2", xScale(frame.epoch));
            marker.attr("cx", xScale(frame.epoch)).attr("cy", yScale(lossOf(frame)));
        },
    };
}
