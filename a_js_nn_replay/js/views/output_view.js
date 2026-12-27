// 右圖: 模型的 predict 對上訓練資料。猜機率的練習多畫一條「分界」: 機率剛好 50% 的地方
import * as d3 from "d3";
import { createProbabilityMap } from "./probability_map.js";
import { formatNumber } from "../format.js";
import { contributions, foldX } from "../model.js";
import { addSignGradient } from "../sign_color.js";
import { linePath, nearestSampleIndex, positionsByColumn, stageSizes, xDomainOf } from "../scales.js";

const MARGIN = { top: 12, right: 12, bottom: 28, left: 36 };

export function createOutputView(container, trainingHistory, { onHover, onLeave }) {
    const { samples, validation = [], columnNames, inputsAt, isOneByOne, isProbability, predict } = trainingHistory;
    if (isProbability && trainingHistory.inputNames.length === 2) {
        return createProbabilityMap(container, trainingHistory, { onHover, onLeave });
    }
    const { width, height } = stageSizes(columnNames).output;

    const xDomain = xDomainOf(trainingHistory);
    const xScale = d3.scaleLinear(xDomain, [MARGIN.left, width - MARGIN.right]);

    // y 軸範圍一定要包含 0, 再上下各留一點空間
    const [yMin, yMax] = d3.extent([0, ...[...samples, ...validation].map((sample) => sample.y)]);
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
        .call(
            d3
                .axisBottom(xScale)
                .ticks(10)
                .tickSize(0)
                .tickPadding(10)
                .tickFormat(isOneByOne ? (position) => `第 ${position} 筆` : null)
        );

    // 訓練初期的線可能衝出圖外, 超出的部分裁掉
    svg.append("clipPath")
        .attr("id", "output-clip")
        .append("rect")
        .attr("x", MARGIN.left)
        .attr("y", MARGIN.top)
        .attr("width", width - MARGIN.left - MARGIN.right)
        .attr("height", height - MARGIN.top - MARGIN.bottom);
    const plot = svg.append("g").attr("clip-path", "url(#output-clip)");

    const predictCurve = plot.append("path").attr("class", "curve").classed("bars", isOneByOne).attr("stroke", signColor);
    const focusedCurve = plot.append("path").attr("class", "curve").classed("bars", isOneByOne).attr("stroke", signColor);

    // 分界: 右邊猜 1, 左邊猜 0 (a 是負的就相反)
    const boundaryLine = plot.append("line").attr("class", "boundary").attr("y1", MARGIN.top).attr("y2", height - MARGIN.bottom);
    const boundaryLabel = svg.append("text").attr("class", "strong halo").attr("y", height - MARGIN.bottom - 60);
    [boundaryLine, boundaryLabel].forEach((element) => element.attr("visibility", "hidden"));   // 猜機率的練習才會打開

    // 驗證資料畫成空心的小圈, 跟訓練資料的實心點區分
    plot.selectAll(".validation-sample")
        .data(validation)
        .join("circle")
        .attr("class", "validation-sample")
        .attr("cx", (sample) => xScale(sample.x))
        .attr("cy", (sample) => yScale(sample.y))
        .attr("r", 3.5);

    plot.selectAll(".sample")
        .data(samples)
        .join("circle")
        .attr("class", "sample")
        .attr("cx", (sample) => xScale(sample.position))
        .attr("cy", (sample) => yScale(sample.y))
        .attr("r", 4.5);

    const crosshair = plot.append("line").attr("class", "crosshair").attr("y1", MARGIN.top).attr("y2", height - MARGIN.bottom);
    const marker = plot.append("circle").attr("class", "marker").attr("r", 6);

    svg.on("pointermove", (event) => {
        onHover({ sampleIndex: nearestSampleIndex(event, svg.node(), xScale, samples), neuron: null });
    }).on("pointerleave", onLeave);

    const line = (points) => linePath(trainingHistory, points, xScale, yScale);

    /** ax + b = 0 時, sigmoid 剛好是 0.5。算法跟折點一樣, 都是 -b / a */
    function renderBoundary({ output }) {
        const boundary = foldX(output);
        const isVisible = boundary !== null && boundary > xDomain[0] && boundary < xDomain[1];
        [boundaryLine, boundaryLabel].forEach((element) => element.attr("visibility", isVisible ? "visible" : "hidden"));
        if (!isVisible) return;
        const x = xScale(boundary);
        boundaryLine.attr("x1", x).attr("x2", x);
        // 靠近右邊界時, 字改寫在線的左邊才不會超出去
        const isNearRight = x > width - 150;
        boundaryLabel
            .attr("x", x + (isNearRight ? -10 : 10))
            .attr("text-anchor", isNearRight ? "end" : "start")
            .text(`分界 x = ${formatNumber(boundary)}`);
    }

    return {
        render({ frame, sample, focusedNeuron }) {
            if (isProbability) renderBoundary(frame);
            const positions = positionsByColumn(trainingHistory, frame, xDomain).at(-1);

            // 滑鼠指著最後一層的某顆 neuron 時, 疊上它單獨的貢獻
            // 前面幾層的沒有直接送進 Σ, 沒有「對 ŷ 的貢獻」可以畫
            // 猜機率的練習也不畫: 貢獻是過 sigmoid 之前的數字, 跟機率不能畫在同一張圖
            const hasFocus =
                !isProbability && focusedNeuron !== null && focusedNeuron.layerIndex === columnNames.length - 1;
            predictCurve
                .attr("d", line(positions.map((position) => [position, predict(frame, inputsAt(position))])))
                .classed("faded", hasFocus);
            focusedCurve.attr("visibility", hasFocus ? "visible" : "hidden");
            if (hasFocus) {
                const contributionAt = (position) => contributions(frame, inputsAt(position))[focusedNeuron.neuronIndex];
                focusedCurve.attr("d", line(positions.map((position) => [position, contributionAt(position)])));
            }

            crosshair.attr("visibility", sample === null ? "hidden" : "visible");
            marker.attr("visibility", sample === null ? "hidden" : "visible");
            if (sample !== null) {
                crosshair.attr("x1", xScale(sample.position)).attr("x2", xScale(sample.position));
                marker.attr("cx", xScale(sample.position)).attr("cy", yScale(predict(frame, sample.inputs)));
            }
        },
    };
}
