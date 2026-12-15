// 右圖: 模型的 predict 對上訓練資料
import * as d3 from "d3";
import { breakpointsByLayer, contributions, predict } from "../model.js";
import { addSignGradient } from "../sign_color.js";
import { nearestSampleIndex, stageSizes, xDomainOf } from "../scales.js";

const MARGIN = { top: 12, right: 12, bottom: 28, left: 36 };

export function createOutputView(container, trainingHistory, { onHover, onLeave }) {
    const { samples, frames } = trainingHistory;
    const { width, height } = stageSizes(frames[0].layers.length).output;

    const xDomain = xDomainOf(trainingHistory);
    const xScale = d3.scaleLinear(xDomain, [MARGIN.left, width - MARGIN.right]);

    // y 軸範圍一定要包含 0, 再上下各留一點空間
    const [yMin, yMax] = d3.extent([0, ...samples.map((sample) => sample.y)]);
    const yPadding = (yMax - yMin) * 0.12;
    const yScale = d3.scaleLinear([yMin - yPadding, yMax + yPadding], [height - MARGIN.bottom, MARGIN.top]);

    const svg = d3.select(container).append("svg").attr("viewBox", [0, 0, width, height]);
    const signColor = addSignGradient(svg, "output-gradient", yScale);

    // ---------- 座標軸 ----------
    svg.append("g")
        .attr("class", "axis")
        .attr("transform", `translate(${MARGIN.left}, 0)`)
        .call(d3.axisLeft(yScale).ticks(6).tickSize(-(width - MARGIN.left - MARGIN.right)).tickPadding(8));
    svg.append("g")
        .attr("class", "axis")
        .attr("transform", `translate(0, ${height - MARGIN.bottom})`)
        .call(d3.axisBottom(xScale).ticks(10).tickSize(0).tickPadding(10));

    // 訓練初期的線可能衝出圖外, 超出的部分裁掉
    svg.append("clipPath")
        .attr("id", "output-clip")
        .append("rect")
        .attr("x", MARGIN.left)
        .attr("y", MARGIN.top)
        .attr("width", width - MARGIN.left - MARGIN.right)
        .attr("height", height - MARGIN.top - MARGIN.bottom);
    const plot = svg.append("g").attr("clip-path", "url(#output-clip)");

    const predictCurve = plot.append("path").attr("class", "curve").attr("stroke", signColor);
    const focusedCurve = plot.append("path").attr("class", "curve").attr("stroke", signColor);

    plot.selectAll(".sample")
        .data(samples)
        .join("circle")
        .attr("class", "sample")
        .attr("cx", (sample) => xScale(sample.x))
        .attr("cy", (sample) => yScale(sample.y))
        .attr("r", 4.5);

    const crosshair = plot.append("line").attr("class", "crosshair").attr("y1", MARGIN.top).attr("y2", height - MARGIN.bottom);
    const marker = plot.append("circle").attr("class", "marker").attr("r", 6);

    svg.on("pointermove", (event) => {
        onHover({ sampleIndex: nearestSampleIndex(event, svg.node(), xScale, samples), neuron: null });
    }).on("pointerleave", onLeave);

    const line = d3.line(([x]) => xScale(x), ([, y]) => yScale(y));

    return {
        render({ frame, sample, focusedNeuron }) {
            const xs = breakpointsByLayer(frame, xDomain).at(-1);

            // 滑鼠指著最後一層的某顆 neuron 時, 疊上它單獨的貢獻
            // 前面幾層的沒有直接送進 Σ, 沒有「對 ŷ 的貢獻」可以畫
            const hasFocus = focusedNeuron !== null && focusedNeuron.layerIndex === frame.layers.length - 1;
            predictCurve.attr("d", line(xs.map((x) => [x, predict(frame, x)]))).classed("faded", hasFocus);
            focusedCurve.attr("visibility", hasFocus ? "visible" : "hidden");
            if (hasFocus) {
                focusedCurve.attr("d", line(xs.map((x) => [x, contributions(frame, x)[focusedNeuron.neuronIndex]])));
            }

            crosshair.attr("visibility", sample === null ? "hidden" : "visible");
            marker.attr("visibility", sample === null ? "hidden" : "visible");
            if (sample !== null) {
                crosshair.attr("x1", xScale(sample.x)).attr("x2", xScale(sample.x));
                marker.attr("cx", xScale(sample.x)).attr("cy", yScale(predict(frame, sample.x)));
            }
        },
    };
}
