import * as d3 from "d3";

// 這裡只改假設的預測值。第 4 步仍然從模型真正算出的梯度出發。
export function showPredictionLoss(section, target, model, pause, format) {
    const loss = prediction => (prediction - target) ** 2 / 2;
    const signed = value => (value > 0 ? "+" : "") + format(value);
    const radius = Math.max(2, Math.ceil(Math.abs(model.error) * 1.25));
    const left = target - radius;
    const right = target + radius;
    section.innerHTML = `
        <h3>① 如果只改預測值，損失會怎麼變？</h3>
        <p>固定正解 y = ${target}。把 ŷ 調到 ${target - 1} 和 ${target + 1} 試試看。兩次都猜差 1，損失都是 0.5，但要往相反的方向調整才能猜中。</p>
        <svg viewBox="0 0 600 304" role="img" aria-label="藍色拋物線表示損失，橘色虛線表示試算點的切線"></svg>
        <label>拖動滑桿試算 ŷ <input type="range" min="${left}" max="${right}" step="0.01"></label>
        <nav>
            <button>猜低 1</button><button>猜中正解</button><button>猜高 1</button>
            <button>回到模型預測 ${format(model.prediction)}</button>
        </nav>
        <div class="trial" aria-live="polite"></div>
        <p>這裡只試算 ŷ，不會改動權重（weight）或上方的網路圖。</p>
        <h3>② 橘色切線怎麼告訴我們方向？</h3>
        <p>沿著藍線從左往右看，ŷ 逐漸變大。橘色切線（tangent）顯示藍線在試算點的傾斜程度。我們用斜率（slope）表示這個方向和大小。</p>
        <div class="difference"></div>
        <h3>③ 電腦怎麼算出這個斜率？</h3>
        <p>剛才算的是一小段的平均斜率。我們想知道的是起點那一瞬間的斜率。數學上，我們把求這個斜率的過程叫做微分（differentiation），用 ∂L/∂ŷ 表示損失 L 對預測值 ŷ 的變化率。</p>
        <p>先把計算拆成兩段。模型先用預測值 ŷ 減去正解 y，算出誤差（error）e。接著才把 e 平方、乘上 ½，算出損失 L。</p>
        <div class="derivation">e = ŷ − y<br>L = ½e²</div>
        <h4>第一段｜ŷ 多一點，e 會多多少？</h4>
        <div class="error-change"></div>
        <p>正解 y 固定，所以 ŷ 增加多少，e 就增加多少。即使把 0.01 換成更小的數，兩者的變化量相除仍然是 1。這就是公式最後那個 <strong>× 1</strong> 的來源。</p>
        <div class="derivation">∂e/∂ŷ = 1</div>
        <h4>第二段｜e 多一點，為什麼平方的斜率是 2e？</h4>
        <p>先把 ½ 放在一旁，只看 e²。假設誤差增加了一小段，我們把這一小段叫做 h。剛才的例子用的是 h = 0.01。</p>
        <p>平方就是自己乘自己。兩個括號各自都多了 h，所以展開時會出現兩次 eh。</p>
        <div class="derivation">(e + h)²<br>= (e + h)(e + h)<br>= e² + eh + eh + h²<br>= e² + 2eh + h²</div>
        <p>我們要算平方增加了多少，所以先減掉原來的 e²。</p>
        <div class="derivation">(e + h)² − e²<br>= e² + 2eh + h² − e²<br>= 2eh + h²</div>
        <p>再除以剛才走的距離 h，就得到這段的平均斜率。</p>
        <div class="derivation">(2eh + h²) ÷ h<br>= 2eh ÷ h + h² ÷ h<br>= 2e + h</div>
        <p>讓 h 越來越接近 0，平均斜率 2e + h 就越來越接近 <strong>2e</strong>。這就是 e² 在起點的斜率。我們先約掉 h，才讓它趨近 0，整個過程都沒有除以 0。</p>
        <h4>把 ½ 放回來，斜率會怎麼變？</h4>
        <p>損失 L 只取 e² 的一半，所以它的變化量也只有一半，斜率跟著減半。</p>
        <div class="derivation">∂L/∂e = ½ × 2e<br>= (½ × 2) × e<br>= e</div>
        <div class="slope-example"></div>
        <h4>兩段的斜率為什麼要相乘？</h4>
        <p class="chain-rule">第一段告訴我們 ŷ 的變化會讓 e 改變多少。第二段告訴我們 e 的變化又會讓 L 改變多少。<br><strong>把兩段的變化率乘起來</strong>，就能從 ŷ 一路算到 L。這叫做<strong>鏈式法則（chain rule）</strong>。</p>
        <div class="derivation">∂L/∂ŷ = (∂L/∂e) × (∂e/∂ŷ)<br>= (½ × 2e) × 1<br>= e × 1<br>= e<br>= ŷ − y</div>
        <h3>④ 回到模型，下一步要傳什麼？</h3>
        <p>模型實際預測 ŷ = ${format(model.prediction)}。代入剛才的公式，我們得到預測值的梯度（gradient）。</p>
        <div class="derivation">∂L/∂ŷ = ${format(model.prediction)} − (${target}) = ${signed(model.error)}</div>
        <p>${model.error === 0 ? "模型剛好猜中，這筆資料不會改變參數。" :
            `模型猜得太${model.error > 0 ? "高" : "低"}，讓 ŷ 往${model.error > 0 ? "左移一點，變小" : "右移一點，變大"}，就能降低損失。這個斜率告訴我們往哪邊調，實際調多少還取決於各參數的梯度和學習率（learning rate）。`}</p>
        <p>模型用權重和偏差（bias）算出 ŷ。下一步，反向傳播（backpropagation）會把 ${signed(model.error)} 傳回去，算出各參數怎麼影響損失。</p>`;

    const chart = d3.select(section.querySelector("svg"));
    const horizontal = d3.scaleLinear([left, right], [58, 570]);
    const vertical = d3.scaleLinear([0, loss(right)], [244, 34]);
    const ticks = d3.range(5).map(index => left + index * radius / 2);
    chart.append("g").attr("transform", "translate(0,244)").call(d3.axisBottom(horizontal).tickValues(ticks).tickFormat(format));
    chart.append("g").attr("transform", "translate(58,0)").call(d3.axisLeft(vertical).ticks(4).tickSize(-512));
    chart.append("text").attr("x", 16).attr("y", 20).text("損失 L");
    chart.append("text").attr("x", 314).attr("y", 292).attr("text-anchor", "middle").text("預測值 ŷ");
    const curve = d3.line().x(horizontal).y(value => vertical(loss(value)));
    chart.append("path").attr("d", curve(d3.range(201).map(index => left + index * radius / 100)))
        .attr("stroke", "var(--positive)").attr("stroke-width", 3).attr("fill", "none");
    chart.append("circle").attr("cx", horizontal(target)).attr("cy", vertical(0)).attr("r", 5).attr("fill", "var(--ink)");
    chart.append("text").attr("x", horizontal(target)).attr("y", 199).attr("text-anchor", "middle")
        .attr("class", "halo").text(`正解 y = ${target}`);
    const tangent = chart.append("line").attr("stroke", "var(--negative)").attr("stroke-width", 3).attr("stroke-dasharray", "7 4");
    const marker = chart.append("circle").attr("r", 7).attr("fill", "var(--negative)").attr("stroke", "var(--surface)");
    const slider = section.querySelector("input");

    function draw(prediction) {
        const slope = prediction - target;
        const current = loss(prediction);
        // 切線只畫在圖內, 避免延伸到負損失區域。
        const span = radius * 0.43;
        const start = Math.max(left, prediction - span, slope > 0 ? prediction - slope / 2 : left);
        const end = Math.min(right, prediction + span, slope < 0 ? prediction - slope / 2 : right);
        const height = value => vertical(current + slope * (value - prediction));
        tangent.attr("x1", horizontal(start)).attr("y1", height(start)).attr("x2", horizontal(end)).attr("y2", height(end));
        marker.attr("cx", horizontal(prediction)).attr("cy", vertical(current));
        slider.value = prediction;
        const direction = slope === 0 ? "切線水平，損失已經降到最低。" :
            slope > 0 ? "切線往右上升。把 ŷ 往左移一點，損失就會下降。" : "切線往右下降。把 ŷ 往右移一點，損失就會下降。";
        section.querySelector(".trial").innerHTML = `<strong>試算 ŷ = ${format(prediction)}　損失 L = ${format(current)}　斜率 = ${signed(slope)}</strong><br>${direction}`;
        section.querySelector(".error-change").innerHTML = `
            <p>沿用上方的試算點，把 ŷ 增加 0.01，正解 y 仍然是 ${target}。</p>
            <div class="derivation">原本的誤差 e = ${format(prediction)} − (${target}) = ${format(slope)}<br>
            新的誤差 e = ${format(prediction + 0.01)} − (${target}) = ${format(slope + 0.01)}<br>
            誤差的變化量 ÷ 預測值的變化量 = 0.01 ÷ 0.01 = 1</div>`;
        section.querySelector(".slope-example").innerHTML = `
            <p>回頭檢查剛才的試算。當 e = ${format(slope)}，如果我們把 h 一次縮小 10 倍，平均斜率會怎麼變？</p>
            <div class="derivation">${[0.1, 0.01, 0.001].map(distance =>
                `當 h = ${distance}，平均斜率為 ½ × (${format(2 * slope)} + ${distance}) = ${format(slope + distance / 2)}`
            ).join("<br>")}</div>
            <p>這些數字越來越接近 ${signed(slope)}，正好就是圖上橘色切線的斜率。</p>`;
        const nearby = loss(prediction + 0.01);
        section.querySelector(".difference").innerHTML = `
            <p>拿試算點來看。當 ŷ 從 ${format(prediction)} 增加到 ${format(prediction + 0.01)}，損失從 ${format(current)} 變成 ${format(nearby)}。用損失的變化量除以 ŷ 的變化量，就得到這一小段的平均斜率。</p>
            <div class="derivation">(${format(nearby)} − ${format(current)}) ÷ 0.01 = ${signed((nearby - current) / 0.01)}</div>`;
    }

    slider.onpointerdown = pause;
    slider.oninput = () => {
        pause();
        draw(Number(slider.value));
    };
    const examples = [target - 1, target, target + 1, model.prediction];
    section.querySelectorAll("button").forEach((button, index) => {
        button.onclick = () => {
            pause();
            draw(examples[index]);
        };
    });
    draw(model.prediction);
}
