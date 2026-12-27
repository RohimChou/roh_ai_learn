// 兩個輸入分別當橫軸和縱軸。背景顯示模型猜 1 的機率，圓圈保留資料的真實答案。
import * as d3 from "d3";
import { stageSizes } from "../scales.js";

const RESOLUTION = 96;

export function createProbabilityMap(container, history, { onHover, onLeave }) {
    const { samples, inputNames, columnNames, predict } = history;
    const { width, height } = stageSizes(columnNames).output;
    const size = Math.min(height - 100, width - 92);
    const left = (width - size) / 2;
    const top = 10;
    const svg = d3.select(container).append("svg").attr("viewBox", [0, 0, width, height]);
    const plot = svg.append("g").attr("transform", `translate(${left},${top})`);

    function inputScale(index, range) {
        const [min, max] = d3.extent(samples, (sample) => sample.inputs[index]);
        const padding = (max - min || 1) * 0.12;
        return d3.scaleLinear([min - padding, max + padding], range);
    }

    const horizontal = inputScale(0, [0, size]);
    const vertical = inputScale(1, [size, 0]);
    const canvas = plot.append("foreignObject").attr("width", size).attr("height", size)
        .append("xhtml:canvas").attr("width", RESOLUTION).attr("height", RESOLUTION)
        .style("width", "100%").style("height", "100%");
    const context = canvas.node().getContext("2d");
    const pixels = context.createImageData(RESOLUTION, RESOLUTION);
    const cell = size / RESOLUTION;
    const grid = d3.range(RESOLUTION ** 2).map((index) => [
        horizontal.invert((index % RESOLUTION + 0.5) * cell),
        vertical.invert((Math.floor(index / RESOLUTION) + 0.5) * cell),
    ]);

    // 當整張圖都是 50% 時，底色與頁面相同，保留圖框讓人看得出範圍。
    plot.append("rect").attr("width", size).attr("height", size).attr("fill", "none").attr("stroke", "var(--grid)");

    // 等高線會沿著圖框封口，只畫內側的分界。
    plot.append("clipPath").attr("id", "map-clip").append("rect")
        .attr("x", cell).attr("y", cell).attr("width", size - 2 * cell).attr("height", size - 2 * cell);
    const boundary = plot.append("path").attr("class", "boundary").attr("fill", "none")
        .attr("clip-path", "url(#map-clip)");
    const contours = d3.contours().size([RESOLUTION, RESOLUTION]);
    const path = d3.geoPath(d3.geoIdentity().scale(cell));

    plot.append("g").attr("class", "axis").attr("transform", `translate(0,${size})`)
        .call(d3.axisBottom(horizontal).ticks(5).tickSize(0).tickPadding(8));
    plot.append("g").attr("class", "axis").call(d3.axisLeft(vertical).ticks(5).tickSize(0).tickPadding(8));
    function label(x, y, text, anchor = "middle") {
        plot.append("text").attr("class", "strong").attr("x", x).attr("y", y).attr("text-anchor", anchor).text(text);
    }
    label(size, size + 20, inputNames[0]);
    label(-12, 10, inputNames[1]);

    const gradient = svg.append("linearGradient").attr("id", "probability-colors");
    const colors = ["--negative", "--surface", "--positive"].map((name, index) => {
        const color = getComputedStyle(container).getPropertyValue(name).trim();
        gradient.append("stop").attr("offset", index / 2).attr("stop-color", color);
        return color;
    });
    const colorAt = d3.scaleLinear([0, 0.5, 1], colors);
    const palette = d3.range(101).map((percent) => d3.rgb(colorAt(percent / 100)));
    plot.append("rect").attr("y", size + 40).attr("width", size).attr("height", 10)
        .attr("rx", 5).attr("fill", "url(#probability-colors)");
    label(0, size + 74, "0%　猜 0", "start");
    label(size / 2, size + 74, "50% 分界");
    label(size, size + 74, "猜 1　100%", "end");

    const points = plot.selectAll(".map-point").data(samples).join("g").attr("class", "map-point")
        .attr("transform", ({ inputs }) => `translate(${horizontal(inputs[0])},${vertical(inputs[1])})`)
        .on("pointerenter", (_, sample) => onHover({ sampleIndex: samples.indexOf(sample), neuron: null }))
        .on("pointerleave", onLeave);
    const circles = points.append("circle").attr("class", "sample");
    points.append("text").attr("text-anchor", "middle").attr("dy", "0.35em")
        .style("fill", "var(--surface)").text((sample) => sample.y);
    const probabilities = points.append("text").attr("class", "strong halo").attr("dy", "0.35em")
        .attr("x", ({ inputs }) => horizontal(inputs[0]) < size / 2 ? 22 : -22)
        .attr("text-anchor", ({ inputs }) => horizontal(inputs[0]) < size / 2 ? "start" : "end");

    let lastFrame;
    return {
        render({ frame, sample }) {
            circles.attr("r", (point) => point === sample ? 17 : 13)
                .style("fill", (point) => point === sample ? "var(--ink)" : "var(--ink-soft)");
            // 滑鼠在表格上移動時，只更新選取的圓圈。
            if (frame === lastFrame) return;
            lastFrame = frame;
            probabilities.text((point) => d3.format(".2%")(predict(frame, point.inputs)));
            const values = grid.map((inputs) => predict(frame, inputs));
            values.forEach((value, index) => {
                const { r, g, b } = palette[Math.round(value * 100)];
                pixels.data.set([r, g, b, 255], index * 4);
            });
            context.putImageData(pixels, 0, 0);
            boundary.attr("d", path(contours.contour(values, 0.5)));
        },
    };
}
