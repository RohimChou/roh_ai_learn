import { createPlayback } from "./playback.js";
import { highlight } from "./highlight.js";

const get = (id) => document.getElementById(id);
const actions = { run: "繼續跑", jump: "跳" };
const models = { copy: "丁", self: "戊", memory: "己", warm: "庚" };
// 戊、己、庚自己玩遊戲，丁不玩。
const players = ["self", "memory", "warm"];
const data = await fetch("training/26_18b_jump_network/replay.json").then(response => response.json());
// 重播檔每一步是一列數字，這裡照 fields 的順序換成有名字的欄位。
const named = (values) => Object.fromEntries(data.fields.map((field, index) => [field, values[index]]));
for (const key of players) data[key].learn = data[key].learn.map(named);
for (const key of Object.keys(models)) data[key].demo = data[key].demo.map(named);

const COUNT = data.kinks.length;
// 恐龍在地上時障礙物至少在 1.5 公尺外，所以曲線和方框都從 1.5 公尺畫到 6 公尺。
const NEAR = data.too_close;
const FAR = data.start[1];
// 恐龍在 2.5 公尺以內起跳才跳得過，所以網路應該在 2.5 公尺改選繼續跑。
const ANSWER = data.passed + data.air * data.speed;
// 跑道畫出 −0.5 到 6 公尺。障礙物跳過以後會到恐龍身後，所以左邊多留半公尺。
const LEFT = -50;
const episodes = data.self.learn.at(-1).episode;
// 丁對答案時對照的三個距離：該跳的、太早跳的、還很遠的。
const SAMPLES = [223, 294, 523];
const steps = Object.fromEntries(Object.keys(models).map(key => [key, { learn: 0, demo: 0 }]));
let mode = new URLSearchParams(location.search).get("mode") === "demo" ? "demo" : "learn";
let method = "copy";
let when = "after";
const player = createPlayback(get("playback"), (step, advance) => {
    if (advance) when = "after";
    steps[method][mode] = step;
    render();
}, data.copy.frames.length - 1);

// 負數改用全形減號，和算式裡的減號一致。
const show = (value) => String(value).replace("-", "−");
// 分數一律顯示到小數第二位以內。例：8.9712 → 8.97。
const score = (value) => show(Number(value.toFixed(2)));
// 程式用公分記距離，畫面換成公尺。例：223 → 2.23。
const meters = (distance) => show((distance / 100).toFixed(2));
const place = (distance) => 100 * (distance - LEFT) / (FAR - LEFT) + "%";
const round = (value) => Math.round(1000 * value) / 1000;

// 網路的 50 個參數排成一列：12 個斜率、12 個偏差值、「繼續跑」12 個權重、「跳」12 個權重、2 個輸出偏差值。
function estimate(weights, distance) {
    const scores = [weights[4 * COUNT], weights[4 * COUNT + 1]];
    for (let index = 0; index < COUNT; index++) {
        const hidden = Math.max(0, weights[index] * distance / 100 + weights[COUNT + index]);
        scores[0] += weights[2 * COUNT + index] * hidden;
        scores[1] += weights[3 * COUNT + index] * hidden;
    }
    return { run: scores[0], jump: scores[1] };
}

// 從近到遠把每一公分問過一次，整理出網路在哪一段選哪個動作。同一組參數只算一次。
const zoneCache = new WeakMap();
function zones(weights) {
    if (zoneCache.has(weights)) return zoneCache.get(weights);
    const list = [];
    for (let distance = NEAR; distance < FAR; distance++) {
        const { run, jump } = estimate(weights, distance);
        const action = jump > run ? "jump" : run > jump ? "run" : "tie";
        if (list.at(-1)?.action === action) list.at(-1).to = distance + 1;
        else list.push({ action, from: distance, to: distance + 1 });
    }
    zoneCache.set(weights, list);
    return list;
}

// 從近到遠看，網路第一次不選跳的距離。正確答案是 2.5 公尺。
function handover(weights) {
    const first = zones(weights)[0];
    return first.action === "jump" ? first.to : NEAR;
}

// 把換手距離寫成一句話的後半段。
function where(point) {
    if (point === NEAR) return "在最近的 1.5 公尺就不選跳，還不會在該跳的地方起跳";
    if (point === FAR) return "在每個距離都選跳";
    return `在 ${meters(point)} 公尺以內選跳，${meters(point)} 公尺開始改選繼續跑`;
}

// 現在選的機器人（戊、己或庚）走完前 count 步時的參數。
const weightsAt = (count) => count ? data[method].snapshots[count - 1] : data.initial;
const handovers = Object.fromEntries(players.map(key => [key, [data.initial, ...data[key].snapshots].map(handover)]));

function total() {
    if (mode === "demo") return data[method].demo.length;
    return method === "copy" ? data.copy.frames.length - 1 : data[method].learn.length;
}

// 回傳這一步是該局的第幾步。
function walked(frames, step) {
    const { episode } = frames[step - 1];
    let count = 0;
    for (let index = step - 1; index >= 0 && frames[index].episode === episode; index--) count++;
    return count;
}

// 把一組估計寫成「繼續跑 3.75 分、跳 −1.32 分」。
function describe(values) {
    return Object.keys(actions).map(action => `${actions[action]} ${score(values[action])} 分`).join("、");
}

// 跳轉按鈕依序帶讀者看這幾個關鍵時刻。
function moments() {
    if (method === "copy") {
        const frames = data.copy.frames;
        const find = (text, test) => ({ label: text, step: frames.findIndex(test) });
        return [
            find("看丁第一次跳過障礙的那一輪", frame => frame.clears > 0),
            find("看丁跳過一半以上的那一輪", frame => frame.clears >= 500),
            find("看丁第一次全部跳過的那一輪", frame => frame.clears === 1000),
            { label: "看最後一輪", step: frames.length - 1 },
        ];
    }
    const { learn: frames, progress } = data[method];
    const find = (text, test) => ({ label: text, step: frames.findIndex(test) + 1 });
    // 每 10 局測試一次。這裡跳到成績最差和最好的那次測試之前的最後一步。
    const tested = (text, clears) => {
        const count = data.test_every * (progress.indexOf(clears) + 1);
        return { label: `${text}（練完第 ${count} 局）`, step: frames.findLastIndex(frame => frame.episode === count) + 1 };
    };
    return [
        find("看第一次跳過障礙", frame => frame.outcome === "clear"),
        find("看第一次沒跳就撞上", frame => frame.action === "run" && frame.outcome === "hit"),
        find("看第一次太早跳", frame => frame.action === "jump" && frame.outcome === "hit"),
        // 庚存夠經驗以後第一次調整網路的那一步。
        ...(method === "warm" ? [{ label: `看庚存夠 ${data.warmup} 筆、第一次調整網路`, step: data.warmup }] : []),
        tested("看測試成績最差的時候", Math.min(...progress)),
        tested("看測試成績最好的時候", Math.max(...progress)),
        { label: "看練習的最後一步", step: frames.length },
    ].filter(moment => moment.step).sort((left, right) => left.step - right.step);
}

function seek(nextMode, step) {
    player.pause();
    mode = nextMode;
    steps[method][mode] = step;
    when = "after";
    render();
}

function segment(key, value, change) {
    for (const button of document.querySelectorAll(`[data-${key}]`)) {
        const option = button.dataset[key];
        button.setAttribute("aria-pressed", option === value);
        button.onclick = () => {
            player.pause();
            change(option);
            render();
        };
    }
}

// 曲線圖的座標：橫軸 1.5 到 6 公尺，縱軸 −12 到 10.5 分。
const X0 = 34, X1 = 372, Y0 = 14, Y1 = 204;
const cx = (distance) => X0 + (X1 - X0) * (distance - NEAR) / (FAR - NEAR);
const cy = (value) => Y1 - (Y1 - Y0) * (Math.max(-12, Math.min(10.5, value)) + 12) / 22.5;

// 每 5 公分問網路一次，連成一條線。
function line(weights, action, kind) {
    const points = [];
    for (let distance = NEAR; distance <= FAR; distance += 5) {
        points.push(`${cx(distance).toFixed(1)},${cy(estimate(weights, distance)[action]).toFixed(1)}`);
    }
    return `<polyline class="${kind} ${action}" points="${points.join(" ")}"/>`;
}

// 乙的分數表每 0.5 公尺一列，同一列裡每個距離的分數都一樣，所以畫出來是階梯。
function stairs(action) {
    const points = [];
    data.table.forEach((row, index) => {
        if ((index + 1) * 50 <= NEAR) return;
        points.push(`${cx(Math.max(NEAR, index * 50)).toFixed(1)},${cy(row[action]).toFixed(1)}`, `${cx((index + 1) * 50).toFixed(1)},${cy(row[action]).toFixed(1)}`);
    });
    return `<polyline class="stairs ${action}" points="${points.join(" ")}"/>`;
}

// weights 是要畫的曲線。ghost 是另一個時間點的參數，畫成淡色線。distance 是障礙物現在的距離。
// picks 是己或庚這一步抽到的經驗各在哪個距離，畫成橫軸上的小三角形。
function drawPlot(weights, { ghost = null, distance = null, picks = [] } = {}) {
    const point = handover(weights);
    const values = distance === null ? null : estimate(weights, distance);
    const flip = cx(point) > 240;
    get("plot").innerHTML =
        [10, 0, -10].map(value => `<line class="grid" x1="${X0}" x2="${X1}" y1="${cy(value)}" y2="${cy(value)}"/><text x="4" y="${cy(value) + 3}">${show(value)} 分</text>`).join("") +
        [150, 200, 300, 400, 500, 600].map(mark => `<text x="${cx(mark)}" y="${Y1 + 24}" text-anchor="middle">${mark / 100}</text>`).join("") +
        `<text x="${X1}" y="${Y1 + 38}" text-anchor="end">障礙物的距離（公尺）</text>` +
        `<rect class="window" x="${cx(NEAR)}" y="${Y1 + 4}" width="${cx(ANSWER) - cx(NEAR)}" height="5" rx="2"/>` +
        stairs("run") + stairs("jump") +
        (ghost ? line(ghost, "run", "ghost") + line(ghost, "jump", "ghost") : "") +
        line(weights, "run", "net") + line(weights, "jump", "net") +
        (point > NEAR && point < FAR ? `<line class="handover" x1="${cx(point)}" x2="${cx(point)}" y1="${Y0}" y2="${Y1}"/>` +
            `<text class="mark" x="${cx(point) + (flip ? -4 : 4)}" y="${Y0 + 8}" text-anchor="${flip ? "end" : "start"}">${meters(point)} 公尺改選繼續跑</text>` : "") +
        (values ? `<line class="here" x1="${cx(distance)}" x2="${cx(distance)}" y1="${Y0 + 14}" y2="${Y1}"/>` +
            Object.keys(actions).map(key => `<circle class="${key}" cx="${cx(distance)}" cy="${cy(values[key])}" r="4"/>`).join("") : "") +
        picks.map(spot => `<path class="pick" d="M${cx(spot)},${Y1} l-4,-8 l8,0 z"/>`).join("");
}

// 跑道下面的方框：網路在哪一段選跳、哪一段選繼續跑。here 是障礙物現在的距離。
function drawZones(weights, here) {
    const names = { jump: "跳", run: "跑", tie: "—" };
    return zones(weights).map(zone => {
        const inside = here !== null && here >= zone.from && here < zone.to;
        return `<div class="segment-box ${zone.action} ${inside ? "here" : ""}" style="left:${place(zone.from)};width:${100 * (zone.to - zone.from) / (FAR - LEFT)}%">` +
            `${zone.from / 100}–${zone.to / 100}<b>${names[zone.action]}</b></div>`;
    }).join("") +
        `<div class="ground"></div><div class="window" style="left:${place(NEAR)};width:${100 * (ANSWER - NEAR) / (FAR - LEFT)}%"></div>`;
}

// 小圖共用的畫法。points 是 [橫軸位置 0 到 1, 縱軸位置 0 到 1]，marks 是縱軸上要標的刻度。
function drawHistory(points, marks, answer = null) {
    const x = (value) => 28 + 264 * value;
    const y = (value) => 100 - 90 * value;
    const [lastX, lastY] = points.at(-1);
    get("chart").innerHTML =
        marks.map(([value, text]) => `<line class="zero" x1="28" x2="292" y1="${y(value)}" y2="${y(value)}"/><text x="2" y="${y(value) + 3}">${text}</text>`).join("") +
        (answer === null ? "" : `<line class="answer" x1="28" x2="292" y1="${y(answer)}" y2="${y(answer)}"/>`) +
        `<polyline class="line" points="${points.map(([left, top]) => `${x(left).toFixed(1)},${y(top).toFixed(1)}`).join(" ")}"/>` +
        `<circle class="now" cx="${x(lastX)}" cy="${y(lastY)}" r="3"/>`;
}

// 丁：一輪一輪對答案。
function renderCopy(step) {
    const frames = data.copy.frames;
    const { epoch, loss, clears, weights } = frames[step];
    const point = handover(weights);
    get("step").innerHTML = `丁對答案第 <b>${epoch}</b> / ${data.epochs} 輪`;
    get("tally").innerHTML = `平均誤差 <b>${loss}</b>`;
    get("runway").innerHTML = drawZones(weights, null);
    get("caption").textContent = !epoch
        ? "丁的網路還沒調整過，每個距離都估 0 分，兩個動作一樣高。丁手上有第 18A 題乙練習完的分數表，丁把它當成答案。"
        : `丁把 450 個距離的答案對過 ${epoch} 輪。從近到遠看，丁的網路${where(point)}。正確答案是在 2.5 公尺改選繼續跑。`;
    get("action").textContent = `現在拿丁的網路去測試 1000 局，會跳過 ${clears} 局。`;
    get("answer-rows").innerHTML = SAMPLES.map(distance => Object.keys(actions).map(action => {
        const answer = data.table[Math.floor(distance / 50)][action];
        const guess = Number(estimate(weights, distance)[action].toFixed(2));
        return `<tr><td>${meters(distance)} 公尺・${actions[action]}</td><td>${show(answer)}</td><td>${show(guess)}</td><td>${score(Math.abs(guess - answer))}</td></tr>`;
    }).join("")).join("");
    get("reason").textContent = "丁把 450 個距離、兩個動作的相差各自平方，再取平均，就是上面的平均誤差。丁每一輪調整網路的 50 個參數，讓平均誤差變小。";
    drawPlot(weights);
    get("guide").textContent = "實線是丁的網路，虛線是乙的分數表，也就是丁要抄的答案。實線越貼近虛線，平均誤差越小。直線標出網路從跳改選繼續跑的距離，底下的綠色橫條是正確的起跳範圍。";
    get("history-title").textContent = "丁對完這一輪，測試會跳過幾局？";
    drawHistory(frames.slice(0, step + 1).map((frame, index) => [index / (frames.length - 1), frame.clears / 1000]), [[1, "1000"], [0.5, "500"], [0, "0"]]);
    get("history-note").textContent = `丁對完第 ${epoch} 輪，測試 1000 局會跳過 ${clears} 局。小圖前 50 輪每輪畫一點，之後每 10 輪畫一點。`;
    showCopyCode(epoch, loss, weights);
}

// 戊、己、庚的練習，以及四台機器人的測試重播。
function renderPlay(step, learning) {
    const model = models[method];
    // 己和庚會把經驗存起來再抽。庚還沒存夠時，這一步抽到的是空的。
    const batching = learning && "batches" in data[method];
    const frames = learning ? data[method].learn : data[method].demo;
    // 第 0 步只讀第一筆的起始距離，恐龍還沒選動作。
    const frame = frames[Math.max(0, step - 1)];
    const { distance, action, reason, episode, reward, outcome, old, next_distance: following, next_best: nextBest } = frame;
    const ended = outcome !== null;
    const before = learning ? weightsAt(Math.max(0, step - 1)) : data[method].weights;
    const after = learning ? weightsAt(step) : data[method].weights;
    const weights = step && when === "before" ? before : after;
    const cell = `${meters(distance)} 公尺的「${actions[action]}」`;
    const target = round(reward + (ended ? 0 : data.discount * nextBest));
    const gained = frames.slice(0, step).filter(item => item.episode === episode).reduce((sum, item) => sum + item.reward, 0);
    get("step").innerHTML = `${learning ? "練習" : "測試"}第 <b>${episode}</b> / ${learning ? episodes : frames.at(-1).episode} 局　本局已選 <b>${step ? walked(frames, step) : 0}</b> 次`;
    get("tally").innerHTML = `本局實得 <b>${show(step ? gained : 0)}</b> 分`;
    // 恐龍跳過以後，障礙物畫在恐龍身後。其他時候照這一步結束時的距離畫。
    const cleared = step && outcome === "clear";
    const shown = cleared ? LEFT + 12 : step ? following : distance;
    get("runway").innerHTML =
        `<div class="dino ${step && action === "jump" ? "air" : ""}" style="left:${place(0)}"><span>🦖</span></div>` +
        (step ? `<div class="cactus ghost" style="left:${place(distance)}">🌵</div>` : "") +
        `<div class="cactus" style="left:${place(shown)}">${step && outcome === "hit" ? "💥" : "🌵"}</div>` +
        `<div class="distance ${cleared ? "low" : ""}" style="left:${place(shown)}">${cleared ? "跳過了" : meters(shown) + " 公尺"}</div>` +
        drawZones(weights, step ? (ended ? null : following) : distance);
    // 跳一次花 2 格畫面，障礙物靠近 2 公尺。繼續跑只花 1 格畫面。
    const airborne = `恐龍在空中 ${data.air} 格畫面，障礙物靠近 ${data.air * data.speed / 100} 公尺。`;
    const result = action === "jump"
        ? airborne + (outcome === "clear" ? `恐龍落地時障礙物已經在腳下，跳過障礙。這一步得 ${reward} 分（跳過得 10 分，這一跳扣 1 分）。`
            : outcome === "hit" ? `恐龍太早跳，落地時障礙物只剩 ${meters(following)} 公尺，來不及再跳，撞上障礙。這一步扣 ${-reward} 分（撞上扣 10 分，這一跳扣 1 分）。`
            : `恐龍落地時障礙物還在 ${meters(following)} 公尺外。這一跳扣 1 分。`)
        : (outcome === "hit" ? `障礙物靠近到 ${meters(following)} 公尺，恐龍來不及跳，撞上障礙。這一步扣 10 分。`
            : `障礙物靠近到 ${meters(following)} 公尺。這一步得 0 分。`);
    get("caption").textContent = !step
        ? `這一局障礙物從 ${meters(distance)} 公尺外出發。${model}不用把距離切成幾段，直接把 ${meters(distance)} 這個數字丟進網路。`
        : `障礙物在 ${meters(distance)} 公尺時，${model}選${actions[action]}。${result}`;
    // 這一步選的那一格直接用訓練當下記下的數字，另一個動作才用參數重算。
    const seen = estimate(before, distance);
    if (step) seen[action] = old;
    const asked = `${model}把 ${meters(distance)} 丟進網路，網路吐出${describe(seen)}`;
    get("action").textContent = !step ? `${asked}。`
        : reason === "explore" ? `${model}這次探索，不看網路的估計，隨機選到${actions[action]}。`
        : reason === "tie" ? `${asked}，兩個動作一樣高，${model}隨機選到${actions[action]}。`
        : `${asked}，${model}選分數最高的${actions[action]}。`;
    const gap = round(target - old);
    const compare = gap > 0 ? `目標比它高 ${show(gap)} 分` : gap < 0 ? `目標比它低 ${show(-gap)} 分` : "和目標一樣";
    // 這一步抽到哪幾筆經驗。每一筆是 [第幾步存的, 調整前的估計, 下一個距離的最高估計, 調整後的估計]。
    const batch = batching && step ? data[method].batches[step - 1] : [];
    // 庚還沒存夠 40 筆：這一步只存不學。
    const waiting = batching && step > 0 && !batch.length;
    get("batch").hidden = !batch.length;
    if (waiting) get("when").hidden = true;
    get("formula").innerHTML = !step ? "按「下一步」看這一局的第一步。"
        : !learning ? `${model}出發前，網路估${cell}值 ${show(old)} 分，這一步實拿 ${show(reward)} 分`
        : waiting ? `${model}存了 ${step} 筆經驗，還不到 ${data.warmup} 筆，這一步只存不學`
        : batching ? `${model}存了 ${step} 筆經驗，這次抽 ${batch.length} 筆一起看`
        : (ended ? `目標 = 這一步實拿 = ${show(target)} 分` : `目標 = ${show(reward)} + ${data.discount} × ${show(nextBest)} = ${show(target)} 分`) +
            `<br>網路估${cell}：${show(old)} → ${show(frame.new)} 分`;
    const next = ended ? null : estimate(before, following);
    if (next) next[next.jump > next.run ? "jump" : "run"] = nextBest;
    get("reason").textContent = !learning ? "測試時機器人不探索，也不調整網路，每一步都選網路估計最高的動作。"
        : !step ? "按右邊的按鈕可以直接跳到關鍵的那一步。"
        : waiting ? `${model}要先存夠 ${data.warmup} 筆經驗才開始調整網路。這段時間網路每個距離都估 0 分，兩個動作一樣高，所以${model}等於隨機亂按。` +
            `${model}亂按的時候，各種距離都會試到跳和繼續跑，存下來的經驗比較多樣。`
        : batching ? `${model}先把剛走的這一步存起來，再從存下來的 ${step} 筆經驗裡隨機抽 ${batch.length} 筆` + (step < data.batch ? `（還存不到 ${data.batch} 筆，所以全部拿來用）` : "") + "。" +
            `${model}用現在的網路替每一筆重新算目標，把每一筆的相差一起算進去，只調整一次參數。` +
            (batch.some(([index]) => index === step) ? "" : "這次沒有抽到剛走的這一步。它已經存起來了，之後還有機會被抽到。")
        : (ended ? "戊這一局結束，沒有下一步可查，目標就是這一步實拿的分數。"
            : `下一個距離是 ${meters(following)} 公尺。戊把 ${meters(following)} 丟進網路，網路吐出${describe(next)}，最高是 ${show(nextBest)} 分。`) +
            `網路原本估 ${show(old)} 分，${compare}。戊沒有表上的格子可以改，只能調整網路的 50 個參數，每個參數一次大約挪動 ${data.step_size}，所以估計只前進一小步。` +
            (gap === 0 && frame.new !== old ? "調整的方法會延續前幾步的方向，所以這一步的估計還是動了一點。" : "");
    if (batching && step) {
        // 每一列是一筆存下來的經驗。目標用現在的網路重新算。
        get("batch-rows").innerHTML = batch.map(([index, was, best, now]) => {
            const past = frames[index - 1];
            const goal = round(past.reward + (best === null ? 0 : data.discount * best));
            const sum = best === null ? `這一局結束，目標 = ${show(goal)}` : `${show(past.reward)} + ${data.discount} × ${show(best)} = ${show(goal)}`;
            return `<tr class="${index === step ? "focus" : ""}"><td>第 ${index} 步${index === step ? "（剛走的）" : ""}<small>第 ${past.episode} 局</small></td>` +
                `<td>${meters(past.distance)} 公尺選${actions[past.action]}</td><td>${sum}</td><td>${show(was)}</td><td>${show(now)}</td></tr>`;
        }).join("");
    }
    if (learning && !batching && step) {
        // 同一次調整會拉動整條曲線。這裡列出前後各 0.5 公尺的同一個動作。
        get("spill-head").textContent = `網路估「${actions[action]}」值幾分？`;
        get("spill-rows").innerHTML = [distance - 50, distance, distance + 50].filter(spot => spot >= NEAR && spot < FAR).map(spot => {
            const visited = spot === distance;
            const was = visited ? old : Number(estimate(before, spot)[action].toFixed(2));
            const now = visited ? frame.new : Number(estimate(after, spot)[action].toFixed(2));
            const note = visited ? "戊這一步在這裡" : was === now ? "沒有來過，分數沒變" : "沒有來過，分數也被拉動";
            return `<tr class="${visited ? "focus" : ""}"><td>${meters(spot)} 公尺</td><td>${show(was)}</td><td>${show(now)}</td><td>${note}</td></tr>`;
        }).join("");
    }
    if (learning && step) {
        const [was, now] = [handover(before), handover(after)];
        get("shift").textContent = waiting ? `${model}這一步沒有調整網路，網路還是每個距離都估 0 分。`
            : (was === now ? `這次調整以後，網路${where(now)}，和調整前一樣。` : `調整前，網路${where(was)}。調整後，網路${where(now)}。`) +
                "正確答案是在 2.5 公尺改選繼續跑。";
    }
    drawPlot(weights, { ghost: learning && step ? (when === "before" ? after : before) : null, distance, picks: batch.map(([index]) => frames[index - 1].distance) });
    const reference = `虛線是第 18A 題乙的分數表，${model}看不到，只給你對照。`;
    get("guide").textContent = !learning ? `直線標出這一步開始時障礙物的距離。${model}選兩條實線裡比較高的那個動作。`
        : !step ? `${model}的網路還沒調整過，每個距離都估 0 分。${reference}`
        : waiting ? `直線標出${model}這一步的距離 ${meters(distance)} 公尺。${model}還沒開始調整網路，兩條線都貼在 0 分。${reference}`
        : `直線標出${model}這一步的距離 ${meters(distance)} 公尺。實線是${when === "after" ? "更新後" : "更新前"}的曲線，淡色線是${when === "after" ? "更新前" : "更新後"}的曲線。` +
            (batching ? `橫軸上的小三角形標出這次抽到的 ${batch.length} 筆經驗各在哪個距離。` : "") + reference;
    if (learning && step) {
        // 小圖畫出換手距離怎麼漂。縱軸 1.5 到 3.5 公尺，超過的畫在邊上。
        const level = (point) => (Math.max(150, Math.min(350, point)) - 150) / 200;
        get("history-title").textContent = `${model}的網路在幾公尺改選繼續跑？`;
        drawHistory(handovers[method].slice(0, step + 1).map((point, index) => [index / frames.length, level(point)]), [[1, "3.5"], [level(ANSWER), "2.5"], [0, "1.5"]], level(ANSWER));
        // 每 10 局測試一次。這裡找出最近一次測試的成績。
        const finished = ended ? episode : episode - 1;
        const tests = Math.floor(finished / data.test_every);
        get("history-note").textContent = `虛線是正確答案 2.5 公尺。到這一步，${model}的網路${where(handovers[method][step])}。` +
            (tests ? `${model}練完第 ${tests * data.test_every} 局時測試 1000 局，跳過 ${data[method].progress[tests - 1]} 局。` : `${model}練完第 ${data.test_every} 局才會第一次測試。`);
        if (batching) showBatchCode(step, batch, frames, before);
        else showPlayCode(frame, target, before, after);
    }
}

function render() {
    const learning = mode === "learn";
    const copying = method === "copy";
    const model = models[method];
    const step = steps[method][mode];
    player.render(step, total());
    segment("mode", mode, value => { mode = value; when = "after"; });
    segment("method", method, value => { method = value; when = "after"; });
    segment("when", when, value => { when = value; });
    get("intro").textContent = !learning ? `丁對完 ${data.epochs} 輪答案，戊、己、庚各練習完 ${episodes} 局。這次四台遇到同樣的起始距離，只問網路，不探索，也不調整網路。`
        : copying ? `按「播放」連續看丁對 ${data.epochs} 輪答案，或按「下一步」慢慢看。前 50 輪每一步是一輪，之後每一步是 10 輪。`
        : `按「播放」連續看${model}練習 ${episodes} 局，或按「下一步」慢慢看。右邊的按鈕可以直接跳到關鍵的那一步。`;
    get("progress").style.width = 100 * step / total() + "%";
    get("title").textContent = `${model}的網路現在估幾分？`;
    get("runway").classList.toggle("idle", learning && copying);
    get("when").hidden = !learning || copying || !step;
    get("answers").hidden = !learning || !copying;
    get("formula").hidden = learning && copying;
    get("shift").hidden = !learning || copying || !step;
    get("spill").hidden = !learning || method !== "self" || !step;
    get("batch").hidden = true;
    get("history").hidden = !learning || (!copying && !step);
    get("leap").hidden = !learning || copying;
    get("tests").hidden = learning;
    document.querySelector(".walkthrough").hidden = !learning || (!copying && !step);
    if (learning && copying) renderCopy(step);
    else renderPlay(step, learning);
    // 跳轉按鈕依序帶讀者看關鍵時刻，最後進入測試。
    const jump = get("continue");
    const upcoming = learning ? moments().find(moment => moment.step > step) : null;
    if (upcoming) {
        jump.textContent = upcoming.label;
        jump.onclick = () => seek("learn", upcoming.step);
    } else if (learning) {
        jump.textContent = "看學完後的測試";
        jump.onclick = () => seek("demo", 1);
    } else {
        jump.textContent = copying ? "回看丁的最後一輪" : "回看練習的最後一步";
        jump.onclick = () => seek("learn", copying ? data.copy.frames.length - 1 : data[method].learn.length);
    }
    get("episode").max = episodes;
    get("episode").onchange = (event) => {
        const wanted = Math.min(episodes, Math.max(1, Number(event.target.value) || 1));
        seek("learn", data[method].learn.findIndex(item => item.episode === wanted) + 1);
    };
    get("reset").onclick = () => seek(mode, 0);
    for (const item of [...get("results").rows, ...get("curve-rows").rows]) item.classList.toggle("focus", item.dataset.method === method);
}

function showLines(title, intro, lines) {
    get("code-title").textContent = title;
    get("code-intro").textContent = intro;
    get("learning-code").replaceChildren();
    for (const [source, note, mark = ""] of lines) {
        const row = document.createElement("span");
        row.className = `code-line ${mark}`;
        if (source) row.append(highlight(source));
        if (note) {
            const comment = document.createElement("span");
            comment.className = "comment";
            comment.textContent = "// " + note;
            row.append(comment);
        }
        get("learning-code").append(row);
    }
}

// 兩段虛擬碼共用的網路。註解代入 2.23 公尺或這一步的距離。
function networkLines(weights, distance) {
    const values = estimate(weights, distance);
    return [
        ["double[] estimate(double meters) {", "網路讀進距離（公尺），回傳「繼續跑」和「跳」各值幾分。"],
        ["    double[] scores = {runBias, jumpBias};", "兩個輸出各有一個偏差值。"],
        ["    for (int i = 0; i < 12; i++) {", "12 顆 ReLU 各算一次。"],
        ["        double hidden = max(0, slope[i] * meters + bias[i]);", "每顆 ReLU 在自己的折點以前輸出 0，過了折點才開始上升。"],
        ["        scores[0] += runWeight[i] * hidden;", "12 顆的輸出各乘一個權重，加起來就是「繼續跑」的分數。"],
        ["        scores[1] += jumpWeight[i] * hidden;", "同樣 12 顆，換另一組權重，加起來是「跳」的分數。"],
        ["    }", ""],
        ["    return scores;", `丟進 ${meters(distance)}，現在回傳 [${score(values.run)}, ${score(values.jump)}]。`],
        ["}", ""],
    ];
}

// 丁的註解固定用 2.23 公尺這個距離。
function showCopyCode(epoch, loss, weights) {
    const answer = data.table[Math.floor(223 / 50)];
    const guess = estimate(weights, 223);
    const [run, jump] = [Number(guess.run.toFixed(2)), Number(guess.jump.toFixed(2))];
    const gaps = [round(run - answer.run), round(jump - answer.jump)];
    const squares = round(gaps[0] ** 2 + gaps[1] ** 2);
    const wrap = (value) => value < 0 ? `(${show(value)})` : show(value);
    showLines("丁怎麼對答案？", "這段 Java 風格虛擬碼（pseudocode）跟著丁的進度代入數字，註解固定看 2.23 公尺這個距離。程式用公分記距離，223 就是 2.23 公尺。", [
        ["", "training/26_18b_jump_network/main.py 第 57–66 行的 create_network 建立網路，第 80–99 行的 copy_table 對答案。"],
        ...networkLines(weights, 223),
        [`for (int epoch = 1; epoch <= ${data.epochs}; epoch++) {`, `丁現在對完 ${epoch} 輪。`, "gap"],
        ["    double total = 0;", ""],
        ["    for (int distance = 150; distance < 600; distance++) {", "丁把 150 到 599 公分這 450 個距離全部看一次。"],
        ["        double[] answer = table[distance / 50];", `乙的表每 50 公分一列。223 ÷ 50 去掉小數是 4，第 4 列記著繼續跑 ${show(answer.run)}、跳 ${show(answer.jump)}。`],
        ["        double[] guess = estimate(distance / 100.0);", `丁的網路現在估繼續跑 ${show(run)}、跳 ${show(jump)}。`],
        ["        total += square(guess[0] - answer[0]);", `繼續跑相差 ${show(gaps[0])}，平方是 ${show(round(gaps[0] ** 2))}。`],
        ["        total += square(guess[1] - answer[1]);", `跳相差 ${show(gaps[1])}，平方是 ${show(round(gaps[1] ** 2))}。2.23 公尺這一筆一共加了 ${show(squares)}。`],
        ["    }", ""],
        ["    double loss = total / 900;", `450 個距離各有兩個動作，一共 900 個相差。現在的平均誤差是 ${loss}。`],
        ["    adjustParameters(loss);", "PyTorch 的 loss.backward() 算出 50 個參數各該往哪邊調，optimizer.step() 再各調一小步。", "active"],
        ["}", ""],
        ["", `→ ${wrap(gaps[0])}² + ${wrap(gaps[1])}² = ${show(squares)}。全部 450 個距離都這樣算，平均起來是 ${loss}。`],
    ]);
}

// 戊的註解直接讀取這一步的重播紀錄。
function showPlayCode({ distance, action, old, reward, outcome, next_distance: following, next_best: nextBest, new: result }, target, before, after) {
    const ended = outcome !== null;
    const index = Object.keys(actions).indexOf(action);
    const gap = round(old - target);
    showLines("戊怎麼用一步的經驗調整網路？", "這段 Java 風格虛擬碼（pseudocode）跟著戊的進度代入數字。算目標的方法和第 18A 題一樣，折扣因子（discount factor）是 0.9。差別在最後一步：戊調整的是網路的參數。", [
        ["", "training/26_18b_jump_network/main.py 第 111–117 行的 learn_once 調整網路，第 138–171 行的 play 算出目標。"],
        ...networkLines(before, distance),
        ["double target = reward;", `這一步實拿 ${show(reward)} 分，目標先取 ${show(reward)} 分。`, "gap"],
        ["if (!ended) {", ended ? "戊這一局結束，跳過下一行。" : `恐龍還沒跳過也沒撞上，下一個距離是 ${meters(following)} 公尺。`],
        ["    target += discount * max(estimate(nextMeters));", ended ? "" : `網路在 ${meters(following)} 公尺最高估 ${show(nextBest)} 分，目標變成 ${show(reward)} + ${data.discount} × ${show(nextBest)} = ${show(target)}。`],
        ["}", ""],
        [`double error = estimate(meters)[${index}] - target;`, `網路估「${actions[action]}」值 ${show(old)} 分，和目標相差 ${show(old)} − ${target < 0 ? `(${show(target)})` : show(target)} = ${show(gap)}。`],
        ["adjustParameters(error);", "PyTorch 的 loss.backward() 算出 50 個參數各該往哪邊調，optimizer.step() 再各調一小步。", "active"],
        ["", `→ 調整後，estimate(${meters(distance)})[${index}] 回傳 ${show(result)}。同一組參數也用來算其他距離，所以附近的分數會跟著變。`],
    ]);
}

// 己和庚的註解用這一步抽到的第一筆經驗當例子。庚多一段「還沒存夠就先不學」。
function showBatchCode(step, batch, frames, before) {
    const model = models[method];
    const patient = method === "warm";
    const source = ["", "training/26_18b_jump_network/main.py 第 120–135 行的 learn_batch 調整網路，第 138–171 行的 play 存經驗、抽經驗。"];
    const save = ["memory.add(justPlayed);", `${model}把剛走的這一步存起來，現在一共存了 ${step} 筆經驗。`, "gap"];
    // 庚存不到 40 筆時，在這裡就結束這一步。
    const wait = !patient ? [] : [
        [`if (memory.size() < ${data.warmup}) {`, batch.length ? `${model}已經存夠 ${data.warmup} 筆，跳過下一行。` : `${model}只存了 ${step} 筆，還不到 ${data.warmup} 筆。`],
        ["    return;", batch.length ? "" : `${model}這一步只存不學，網路沒有改變。`, batch.length ? "" : "active"],
        ["}", ""],
    ];
    if (!batch.length) {
        return showLines(`${model}存夠經驗以前在做什麼？`, `這段 Java 風格虛擬碼（pseudocode）跟著${model}的進度代入數字。${model}要先存夠 ${data.warmup} 筆經驗，才開始抽經驗、調整網路。`, [source, save, ...wait]);
    }
    const [index, was, best] = batch[0];
    const past = frames[index - 1];
    const column = Object.keys(actions).indexOf(past.action);
    const goal = round(past.reward + (best === null ? 0 : data.discount * best));
    const gap = round(was - goal);
    showLines(`${model}怎麼用存下來的經驗調整網路？`, `這段 Java 風格虛擬碼（pseudocode）跟著${model}的進度代入數字，註解用這次抽到的第一筆（第 ${index} 步）當例子。算目標的方法和戊一樣，差別是${model}一次算 ${batch.length} 筆，再一起調整。`, [
        source,
        ...networkLines(before, past.distance),
        save,
        ...wait,
        [`List<Step> batch = pickRandom(memory, ${data.batch});`, `${model}這次抽到第 ${batch.map(([picked]) => picked).join("、")} 步。`],
        ["double total = 0;", ""],
        ["for (Step past : batch) {", `下面的註解看第 ${index} 步：${meters(past.distance)} 公尺選${actions[past.action]}，實拿 ${show(past.reward)} 分。`],
        ["    double target = past.reward;", `目標先取這一步的 ${show(past.reward)} 分。`],
        ["    if (!past.ended) {", best === null ? "這一步結束了那一局，跳過下一行。" : `這一步之後的距離是 ${meters(past.next_distance)} 公尺。`],
        ["        target += discount * max(estimate(past.nextMeters));", best === null ? "" : `現在的網路在 ${meters(past.next_distance)} 公尺最高估 ${show(best)} 分，目標變成 ${show(past.reward)} + ${data.discount} × ${show(best)} = ${show(goal)}。`],
        ["    }", ""],
        [`    double error = estimate(past.meters)[past.action] - target;`, `現在的網路估 ${show(was)} 分，和目標相差 ${show(was)} − ${goal < 0 ? `(${show(goal)})` : show(goal)} = ${show(gap)}。`],
        ["    total += error * error / 2;", `${batch.length} 筆各算一個相差，平方後加起來。`],
        ["}", ""],
        ["adjustParameters(total / batch.size());", `${model}把 ${batch.length} 筆平均以後，只調整一次參數。PyTorch 用的是 loss.backward() 和 optimizer.step()。`, "active"],
        ["", `→ 調整後，estimate(${meters(past.distance)})[${column}] 回傳 ${show(batch[0][3])}。`],
    ]);
}

// 測試結果：六台機器人遇到同樣的 1000 個起始距離。甲和乙的成績來自第 18A 題。
const rows = [
    [null, "甲（第 18A 題）", "查分數表，每 1 公尺切一段", "5 列 × 2 個動作 = 10 個", data.table_tests.coarse],
    [null, "乙（第 18A 題）", "查分數表，每 0.5 公尺切一段", "9 列 × 2 個動作 = 18 個", data.table_tests.fine],
    ["copy", "丁", "問神經網路，網路照抄乙的分數表", "50 個參數", data.copy.test],
    ["self", "戊", `問神經網路，網路自己玩 ${episodes} 局，一次看 1 筆`, "50 個參數", data.self.test],
    ["memory", "己", `問神經網路，網路自己玩 ${episodes} 局，一次抽 ${data.batch} 筆`, "50 個參數", data.memory.test],
    ["warm", "庚", `問神經網路，和己一樣，但是先存夠 ${data.warmup} 筆才開始學`, "50 個參數", data.warm.test],
];
for (const [key, model, how, size, test] of rows) {
    const item = get("results").insertRow();
    if (key) item.dataset.method = key;
    for (const text of [model, how, size, `${test.clears} 局`, `${test.hits} 局`, `${show(test.average)} 分`]) item.insertCell().textContent = text;
}

// 戊、己、庚每練習 10 局測試一次的成功率，畫在同一張圖上。
const range = (key) => {
    const { progress } = data[key];
    const [worst, best] = [Math.min(...progress), Math.max(...progress)];
    const tested = (clears) => data.test_every * (progress.indexOf(clears) + 1);
    // 後半段是第 160 局到第 300 局的 15 次測試。
    const late = progress.slice(progress.length / 2);
    return `${models[key]}的成功率最低是 ${worst / 10}%（練完第 ${tested(worst)} 局），最高是 ${best / 10}%（練完第 ${tested(best)} 局）。` +
        `後半段的 ${late.length} 次測試裡，${models[key]}最低是 ${Math.min(...late) / 10}%。`;
};
get("progress-note").textContent = `戊、己、庚每練習 ${data.test_every} 局就停下來測試 1000 局，各測了 ${data.self.progress.length} 次。` + players.map(range).join("");
const count = data.self.progress.length;
const px = (index) => 46 + 580 * index / (count - 1);
const py = (clears) => 160 - 140 * clears / 1000;
// 靠近右邊的標籤改成靠右對齊，才不會被圖的邊界切掉。
const anchor = (index) => index > count - 4 ? "end" : "middle";
get("progress-chart").innerHTML =
    [0, 500].map(clears => `<line class="grid" x1="46" x2="626" y1="${py(clears)}" y2="${py(clears)}"/><text x="6" y="${py(clears) + 4}">${clears / 10}%</text>`).join("") +
    `<line class="best" x1="46" x2="626" y1="${py(1000)}" y2="${py(1000)}"/><text x="6" y="${py(1000) + 4}">100%</text>` +
    [10, 100, 200, 300].map(played => `<text x="${px(played / data.test_every - 1)}" y="182" text-anchor="${anchor(played / data.test_every - 1)}">練完第 ${played} 局</text>`).join("") +
    players.map(key => `<polyline class="line ${key}" points="${data[key].progress.map((clears, index) => `${px(index).toFixed(1)},${py(clears).toFixed(1)}`).join(" ")}"/>` +
        data[key].progress.map((clears, index) => `<circle class="${key}" cx="${px(index)}" cy="${py(clears)}" r="2.5"/>`).join("")).join("");

// 換 20 個亂數種子的平均成功率。戊、己、庚另外列出最差和最好的種子。
get("curve-head").innerHTML = "<tr><th>機器人怎麼估分數？</th>" + data.checkpoints.map(played => `<th>練習 ${played} 局</th>`).join("") + "</tr>";
const tables = { coarse: "甲查分數表，每 1 公尺切一段", fine: "乙查分數表，每 0.5 公尺切一段", tiny: "丙查分數表，每 1 公分切一段" };
for (const [key, name] of Object.entries(tables)) {
    const item = get("curve-rows").insertRow();
    item.insertCell().textContent = name;
    for (const rate of data.table_curves[key]) item.insertCell().textContent = `跳過 ${rate}%`;
}
for (const [key, name] of [["self", "戊問神經網路，一次看 1 筆"], ["memory", `己問神經網路，一次抽 ${data.batch} 筆`], ["warm", `庚和己一樣，先存夠 ${data.warmup} 筆才開始學`]]) {
    const item = get("curve-rows").insertRow();
    item.dataset.method = key;
    item.insertCell().textContent = name;
    data[key].curves.average.forEach((rate, index) => {
        item.insertCell().innerHTML = `平均跳過 ${rate}%<small>${data[key].curves.lowest[index]}% 到 ${data[key].curves.highest[index]}%</small>`;
    });
}

const saved = player.rememberProgress(() => ({ mode, method, when, steps }));
if (saved) {
    ({ mode, method, when } = saved);
    Object.assign(steps, saved.steps);
}
render();
