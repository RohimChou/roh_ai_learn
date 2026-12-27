// 左圖: x → 第一層 → (第二層 → …) → 加總 Σ → ŷ, 幾層都能畫
// 沒有 hidden 的練習: 輸入 → 送進模型的形狀 (例: x²) → 加總 Σ → ŷ
// 猜機率的練習: Σ 和 ŷ 中間多一步 sigmoid
import * as d3 from "d3";
import { deadNeurons, foldX, foldsOfLine, layerOutputs, outputSum } from "../model.js";
import {
    formatAnswer,
    formatCompact,
    formatFirstLayerNeuron,
    formatMultiplier,
    formatNumber,
    formatShort,
    formatWeightedSum,
} from "../format.js";
import { addSignGradient, signClass } from "../sign_color.js";
import {
    linePath,
    maxContribution,
    maxWeight,
    nearestSampleIndex,
    outputRangeByColumn,
    positionsByColumn,
    stageSizes,
    xDomainOf,
} from "../scales.js";

const MIN_ROW_HEIGHT = 132;   // 一顆 neuron 至少要佔的高度 (小圖 + 上下文字)
const TILE_HEIGHT = 80;
// 上下文字放不下時的精簡畫法: 公式和答案寫進小圖裡, 折點改成指著才寫在右下角
const COMPACT_ROW_HEIGHT = 33;   // 再矮就看不清楚, 超過一個畫面高也沒關係
const COMPACT_GAP = 8;   // 上下兩張小圖的間隔
const FORMULA_TILE_HEIGHT = 40;   // 小圖比這個還矮就寫不下公式, 只寫名字
const CIRCLE_RADIUS = 24;   // x、Σ、ŷ 三個圈一樣大, 要放得下 "16.53"
const INPUT_X = 36;
const MAX_INPUTS_IN_FORMULA = 2;   // 第二層以後, 輸入超過這個數量公式會太長, 只寫摘要

/** 左右方向的排版: 每層小圖的左緣、小圖寬度、Σ 與 ŷ 的位置 */
function horizontalLayout(layerCount, width) {
    if (layerCount === 1) {
        return { tileXs: [180], tileWidth: 240, sumX: 568, predictX: 684 };
    }
    const tileXs = d3.range(layerCount).map((layerIndex) => 110 + layerIndex * 330);
    return { tileXs, tileWidth: 200, sumX: width - 130, predictX: width - 36 };
}

export function createNetworkView(container, trainingHistory, { onHover, onLeave }) {
    const { samples, inputNames, inputsAt, columnNames, hasHidden, hasFixedOutput, isOneByOne, isProbability, predict } =
        trainingHistory;
    const layerSizes = columnNames.map((names) => names.length);
    const lastLayerIndex = layerSizes.length - 1;

    const stage = stageSizes(columnNames).network;
    const { tileXs, tileWidth, sumX, predictX } = horizontalLayout(layerSizes.length, stage.width);
    // 顆數少就平均分配高度, 顆數多就把圖拉高
    const rowCount = d3.max(layerSizes);
    const isCompact = rowCount * MIN_ROW_HEIGHT > stage.height;
    const height = Math.max(stage.height, rowCount * (isCompact ? COMPACT_ROW_HEIGHT : MIN_ROW_HEIGHT));
    const tileHeight = isCompact ? Math.min(TILE_HEIGHT, height / rowCount - COMPACT_GAP) : TILE_HEIGHT;
    const centerY = height / 2;

    // 把每一層的 neuron 攤平成一個清單, 一顆對應一張小圖
    const neurons = layerSizes.flatMap((size, layerIndex) =>
        d3.range(size).map((neuronIndex) => ({
            layerIndex,
            neuronIndex,
            name: columnNames[layerIndex][neuronIndex],
            left: tileXs[layerIndex],
            centerY: (height / size) * (neuronIndex + 0.5),
        }))
    );
    const neuronsIn = (layerIndex) => neurons.filter((neuron) => neuron.layerIndex === layerIndex);

    const inputYs = inputNames.map((_, index) => (height / inputNames.length) * (index + 0.5));

    // 所有連線。source 是 null 代表從輸入出來, target 是 null 代表送進 Σ
    const links = [
        // 每顆隱藏神經元都讀取全部輸入。沒有隱藏層時，小圖只顯示自己的輸入。
        ...neuronsIn(0).flatMap((target) => {
            const indices = hasHidden ? inputNames.map((_, index) => index) : [isOneByOne ? target.neuronIndex : 0];
            return indices.map((inputIndex) => ({ source: null, target, inputIndex }));
        }),
        ...neurons.flatMap((source) => {
            const targets = source.layerIndex === lastLayerIndex ? [null] : neuronsIn(source.layerIndex + 1);
            return targets.map((target) => ({ source, target }));
        }),
    ];

    // 同一層的小圖共用一組刻度, 高矮才能互相比較
    // 左右各留半欄，讓第一筆與最後一筆的輸入標籤也能置中。
    const showBarLabels = trainingHistory.showBarLabels && !isCompact;
    const xDomain = showBarLabels ? [0.5, samples.length + 0.5] : xDomainOf(trainingHistory);
    const xScale = d3.scaleLinear(xDomain, [0, tileWidth]);
    const yScales = outputRangeByColumn(trainingHistory).map(([min, max]) =>
        d3.scaleLinear([min, max || 1], isCompact ? [tileHeight - 3, 3] : [tileHeight - 8, showBarLabels ? 24 : 6])
    );

    // 線的粗細: 用整段訓練裡最大的值當最粗, 播放時粗細才有可比性
    const thickest = isCompact ? 8 : 12;
    const weightThickness = d3.scaleLinear([0, maxWeight(trainingHistory)], [1, thickest]);
    const contributionThickness = d3.scaleLinear([0, maxContribution(trainingHistory) || 1], [1, thickest]);

    const svg = d3.select(container).append("svg").attr("viewBox", [0, 0, stage.width, height]);
    const signColor = addSignGradient(svg, "neuron-gradient", yScales[0]);   // 每層的 0 都在同樣高度, 共用一個漸層

    // ---------- 連線 (先畫, 才會被方塊蓋在下面) ----------
    const linkPath = d3.linkHorizontal();
    const linkLines = svg
        .append("g")
        .selectAll("path")
        .data(links)
        .join("path")
        .attr("d", ({ source, target, inputIndex }) =>
            linkPath({
                source: source === null ? [INPUT_X, inputYs[inputIndex]] : [source.left + tileWidth, source.centerY],
                target: target === null ? [sumX, centerY] : [target.left, target.centerY],
            })
        );
    svg.append("line")
        .attr("class", "crosshair")
        .attr("x1", sumX)
        .attr("x2", predictX)
        .attr("y1", centerY)
        .attr("y2", centerY);

    // 送進 Σ 的線旁邊寫 output weight, 例: "× −0.58"; 指著資料時後面接乘完的答案, 例: "× −0.58 = −1.56"
    // 往下彎的線寫在上方、往上彎的線寫在下方, 字才不會被線切過去
    const outputWeightLabels = svg
        .append("g")
        .selectAll("text")
        .data(neuronsIn(lastLayerIndex))
        .join("text")
        .attr("class", "link-label")
        .classed("compact", isCompact)
        .attr("x", (neuron) => neuron.left + tileWidth + 8)
        .attr("y", (neuron) => {
            const [above, below] = isCompact ? [-5, 13] : [-12, 22];
            return neuron.centerY + (neuron.centerY <= centerY ? above : below);
        });
    const multipliers = outputWeightLabels.append("tspan");
    const multipliedAnswers = outputWeightLabels.append("tspan").attr("class", "answer-text").attr("dx", 4);

    // ---------- 輸入、加總 Σ、ŷ ----------
    const inputLabels = inputNames.map((name, index) => drawCircleNode(INPUT_X, inputYs[index], name));
    drawCircleNode(sumX, centerY, "Σ");
    const predictLabel = drawCircleNode(predictX, centerY, "?");
    svg.append("text")
        .attr("x", predictX)
        .attr("y", centerY - CIRCLE_RADIUS - 10)
        .attr("text-anchor", "middle")
        .text("ŷ");
    const outputBiasLabel = svg
        .append("text")
        .attr("x", sumX)
        .attr("y", centerY + CIRCLE_RADIUS + 18)
        .attr("text-anchor", "middle");

    // 猜機率的練習: 在 Σ 到 ŷ 的線上面寫 sigmoid, 線下面寫還沒過 sigmoid 的加總 z
    const [, sumLabel] = [["sigmoid", -8], ["", 18]].map(([text, offset]) =>
        svg
            .append("text")
            .attr("x", (sumX + predictX) / 2)
            .attr("y", centerY + offset)
            .attr("text-anchor", "middle")
            .text(isProbability ? text : "")
    );

    function drawCircleNode(x, y, text) {
        svg.append("circle").attr("class", "node").attr("cx", x).attr("cy", y).attr("r", CIRCLE_RADIUS);
        return svg
            .append("text")
            .attr("class", "strong circle-text")
            .attr("x", x)
            .attr("y", y)
            .attr("dy", "0.35em")
            .attr("text-anchor", "middle")
            .text(text);
    }

    // ---------- 每顆 neuron 一張小圖 ----------
    const tiles = svg
        .append("g")
        .selectAll("g")
        .data(neurons)
        .join("g")
        .attr("class", "neuron")
        .classed("small-text", layerSizes.length > 1 || (isOneByOne && hasHidden))   // 兩層以上公式較長、小圖又窄, 字小一點才放得下
        .attr("transform", (neuron) => `translate(${neuron.left}, ${neuron.centerY - tileHeight / 2})`)
        .on("pointermove", function (event, { layerIndex, neuronIndex }) {
            onHover({
                sampleIndex: nearestSampleIndex(event, this, xScale, samples),
                neuron: { layerIndex, neuronIndex },
            });
        })
        .on("pointerleave", onLeave);

    tiles.append("rect").attr("class", "node").attr("width", tileWidth).attr("height", tileHeight).attr("rx", 8);
    const areas = tiles.append("path").attr("class", "curve-area").attr("fill", signColor);
    const curves = tiles.append("path").attr("class", "curve").classed("bars", isOneByOne).attr("stroke", signColor);
    const crosshairs = tiles.append("line").attr("class", "crosshair").attr("y1", 0).attr("y2", tileHeight);
    const markers = tiles.append("circle").attr("class", "marker").attr("r", 5);

    // 上方寫這顆的公式 (指著資料時後面接答案); 下方左邊寫狀態, 右邊寫折點
    const formulas = tiles
        .append("text")
        .attr("class", "strong formula-label")
        .classed("compact", isCompact)
        .attr("y", -8);
    const statusMarks = tiles.append("text").attr("y", tileHeight + (showBarLabels ? 36 : 16));
    const footnotes = tiles.append("text").attr("x", tileWidth).attr("y", tileHeight + 16).attr("text-anchor", "end");

    // 下方固定標出輸入，上方的數字跟著訓練更新，零高度的長條也能讀到。
    const bars = tiles.selectAll(".bar-label").data((neuron) =>
        showBarLabels ? samples.map((point) => ({ neuron, point })) : []
    ).join("g").attr("class", "bar-label").attr("text-anchor", "middle")
        .attr("transform", ({ point }) => `translate(${xScale(point.position)},0)`);
    const barInputs = bars.append("text").attr("y", tileHeight + 16)
        .text(({ point }) => `(${point.inputs.join(", ")})`);
    const barValues = bars.append("text").attr("class", "strong halo");

    // 精簡畫法: 公式寫在小圖裡面的左上角, 指著的那顆在右下角寫折點 (那裡沒有線經過)
    if (isCompact) {
        formulas.attr("x", 6).attr("y", 13);
    }
    const [detailFormula, detailFold] = [height - 28, height - 8].map((y) =>
        svg.append("text").attr("x", stage.width - 12).attr("y", y).attr("text-anchor", "end")
    );
    detailFormula.attr("class", "strong");

    const drawLine = (points, yScale) => linePath(trainingHistory, points, xScale, yScale);
    const drawArea = (points, yScale) =>
        isOneByOne ? "" : d3.area(([x]) => xScale(x), yScale(0), ([, y]) => yScale(y))(points);

    /** 這顆的公式, 例: "n1 = relu(0.92x − 0.55)"、"m1 = relu(1.24·n1 + 0.71·n2 − 0.92)" */
    function describeFormula(frame, { layerIndex, neuronIndex, name }) {
        if (!hasHidden) return name;   // 輸入沒有公式, 只寫名字, 例: "x²"
        const neuron = frame.layers[layerIndex][neuronIndex];
        if (layerIndex === 0) {
            if (isOneByOne) return `${name} = relu(${formatWeightedSum(neuron, inputNames)})`;
            return `${name} = ${formatFirstLayerNeuron(neuron)}`;
        }
        const previousNames = neuronsIn(layerIndex - 1).map((input) => input.name);
        if (previousNames.length > MAX_INPUTS_IN_FORMULA) {
            return `${name} = relu(${previousNames[0]}~${previousNames.at(-1)} 加權加總)`;
        }
        return `${name} = relu(${formatWeightedSum(neuron, previousNames)})`;
    }

    /** 折點在哪。第一層只有一個, 第二層以後可能有好幾個 */
    function describeFolds(frame, { layerIndex, neuronIndex }, points) {
        if (!hasHidden || isOneByOne) return "";
        if (layerIndex === 0) {
            // 就算在圖外也寫出來, 例: 死掉的 neuron 折點跑到多遠
            const fold = foldX(frame.layers[0][neuronIndex]);
            return fold === null ? "沒有折點" : `折點 x = ${formatNumber(fold)}`;
        }
        // 兩個折點很近時, 寫出來會是同一個數字, 只寫一次
        const folds = new Set(foldsOfLine(points).map(formatCompact));
        if (folds.size === 0) return "沒有折點";
        // 位置只夠寫三個, 再多就只寫數量
        return folds.size > 3 ? `${folds.size} 個折點` : `折點 ${[...folds].join("、")}`;
    }

    return {
        render({ frame, sample, focusedNeuron }) {
            // ---------- 先把這一格要用的數字算好 ----------
            // 門和死掉都是 relu 才有的事, 沒有 hidden 的練習不會發生
            const dead = deadNeurons(frame, samples);
            const isDead = ({ layerIndex, neuronIndex }) => hasHidden && dead[layerIndex][neuronIndex];

            // 指著某筆資料時, 每顆 neuron 當下的輸出; 門關著 (輸出 0) 的變淡: 這筆資料不會更新到它
            const outputsNow = sample === null ? null : layerOutputs(frame, sample.inputs);
            const outputOf = ({ layerIndex, neuronIndex }) => outputsNow[layerIndex][neuronIndex];
            const isGateClosed = (neuron) => hasHidden && sample !== null && outputOf(neuron) === 0;

            const positions = positionsByColumn(trainingHistory, frame, xDomain);
            const pointsOf = ({ layerIndex, neuronIndex }) =>
                positions[layerIndex].map((x) => [x, layerOutputs(frame, inputsAt(x))[layerIndex][neuronIndex]]);

            // ---------- 連線 ----------
            // 沒有 hidden 時, 輸入到小圖只是照抄或先算成幾次方, 沒有 weight 可以看
            const isFixedLink = ({ source }) => source === null && !hasHidden;
            const weightOf = ({ source, target, inputIndex }) => {
                const receiver = target === null ? frame.output : frame.layers[target.layerIndex][target.neuronIndex];
                return receiver.weights[source === null ? inputIndex : source.neuronIndex];
            };
            // x 出來的線永遠看 weight; 其他的線在指著某個 x 時改看貢獻, 粗細才會跟下面算式的數字一致
            const showsContribution = ({ source }) => sample !== null && source !== null;
            const valueOf = (link) => isFixedLink(link) ? 0 : weightOf(link) * (showsContribution(link) ? outputOf(link.source) : 1);
            // 兩端只要有一顆死了, 這條線就沒有作用
            const isDeadLink = ({ source, target }) => [source, target].some((end) => end !== null && isDead(end));

            linkLines
                .attr("class", (link) => `link ${isDeadLink(link) ? "dead" : signClass(valueOf(link))}`)
                .attr("stroke-width", (link) => {
                    if (isDeadLink(link) || isFixedLink(link)) return 1.5;
                    const thickness = showsContribution(link) ? contributionThickness : weightThickness;
                    return thickness(Math.abs(valueOf(link)));
                })
                // 收的那顆門關著, 送過去也沒用, 變淡
                .classed("faded", (link) => !isDeadLink(link) && link.target !== null && isGateClosed(link.target));

            // ---------- 小圖 ----------
            areas.attr("d", (neuron) => drawArea(pointsOf(neuron), yScales[neuron.layerIndex]));
            curves
                .attr("d", (neuron) => drawLine(pointsOf(neuron), yScales[neuron.layerIndex]))
                .classed("faded", isGateClosed);
            barInputs.classed("strong", ({ point }) => point === sample);
            barValues.each(function ({ neuron, point }) {
                const value = layerOutputs(frame, point.inputs)[neuron.layerIndex][neuron.neuronIndex];
                d3.select(this).attr("y", yScales[neuron.layerIndex](value) - 9).text(formatCompact(value));
            });
            tiles.classed(
                "focused",
                ({ layerIndex, neuronIndex }) =>
                    focusedNeuron?.layerIndex === layerIndex && focusedNeuron?.neuronIndex === neuronIndex
            );

            const describeFormulaNow = (neuron) => {
                const formula = describeFormula(frame, neuron);
                return sample === null ? formula : `${formula} ${formatAnswer(outputOf(neuron))}`;
            };
            const describeStatus = (neuron) => {
                if (isDead(neuron)) return "死了";
                return isGateClosed(neuron) ? "門關著" : "";
            };
            if (isCompact) {
                const hasFormulaInTile = tileHeight >= FORMULA_TILE_HEIGHT;
                formulas.text((neuron) => {
                    const text = hasFormulaInTile ? describeFormulaNow(neuron) : neuron.name;
                    return isDead(neuron) ? `${text} 死了` : text;
                });
                const focused = neurons.find(
                    ({ layerIndex, neuronIndex }) =>
                        focusedNeuron?.layerIndex === layerIndex && focusedNeuron?.neuronIndex === neuronIndex
                );
                // 小圖裡已經有公式的話, 這裡只寫是哪一顆
                const describeFocused = hasFormulaInTile ? ({ name }) => name : describeFormulaNow;
                detailFormula.text(focused ? describeFocused(focused) : "");
                detailFold.text(
                    focused
                        ? [describeStatus(focused), describeFolds(frame, focused, pointsOf(focused))].filter(Boolean).join("，")
                        : "指著小圖，看那一顆的折點"
                );
            } else {
                formulas.text(describeFormulaNow);
                statusMarks.text(describeStatus);
                footnotes.text((neuron) => describeFolds(frame, neuron, pointsOf(neuron)));
            }
            multipliers.text(({ neuronIndex }) =>
                hasFixedOutput ? "" : formatMultiplier(frame.output.weights[neuronIndex])
            );
            multipliedAnswers.text((neuron) => {
                // 沒學 output weight 的練習都是乘 1, 答案跟小圖上面寫的一樣, 不重複寫
                if (sample === null || hasFixedOutput) return "";
                return formatAnswer(outputOf(neuron) * frame.output.weights[neuron.neuronIndex]);
            });

            // ---------- 圈圈 ----------
            inputLabels.forEach((label, index) => {
                label.text(sample === null ? inputNames[index] : formatCompact(sample.rawInputs[index]));
            });
            // 沒指著資料就沒有單一的 ŷ, 顯示 "?"
            predictLabel.text(sample === null ? "?" : formatShort(predict(frame, sample.inputs), trainingHistory.probabilityDigits));
            outputBiasLabel.text(`bias ${formatNumber(frame.output.bias)}`);
            sumLabel.text(isProbability && sample !== null ? `z ${formatShort(outputSum(frame, sample.inputs))}` : "");

            crosshairs.attr("visibility", sample === null ? "hidden" : "visible");
            markers.attr("visibility", sample === null ? "hidden" : "visible");
            if (sample !== null) {
                crosshairs.attr("x1", xScale(sample.position)).attr("x2", xScale(sample.position));
                markers
                    .attr("cx", xScale(sample.position))
                    .attr("cy", (neuron) => yScales[neuron.layerIndex](outputOf(neuron)));
            }
        },
    };
}
