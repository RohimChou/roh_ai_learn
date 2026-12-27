// 這裡只處理抽獎、決策和紀錄。演算法與 training/26_15_bandit/main.py 相同。
export const MACHINES = ["A", "B", "C"];
export const STRATEGIES = { random: "隨機", greedy: "貪婪", epsilon: "ε 貪婪" };
export const PULLS = 100;

export function draws(seed) {
    let state = seed;
    return () => {
        state = (state * 16807) % 2147483647;
        return state / 2147483647;
    };
}

export function environment(seed, swap) {
    const random = draws(seed);
    random();   // 相鄰場次的第一個亂數太接近，從第二個開始洗牌
    const rates = [0.2, 0.45, 0.8];
    for (let last = 2; last > 0; last--) {
        const other = Math.floor(random() * (last + 1));
        [rates[last], rates[other]] = [rates[other], rates[last]];
    }
    return Array.from({ length: PULLS }, (_, index) => {
        if (swap && index === 50) {
            const best = rates.indexOf(Math.max(...rates));
            const worst = rates.indexOf(Math.min(...rates));
            [rates[best], rates[worst]] = [rates[worst], rates[best]];
        }
        return {
            rates: [...rates],
            rewards: rates.map((rate) => Number(random() < rate)),
            exploreDraw: random(),
            choiceDraw: random(),
        };
    });
}

// 每一格保留當時的計數，往回拖時間軸時不會讀到未來的資料。
export function initialFrame() {
    return { counts: [0, 0, 0], wins: [0, 0, 0], score: 0 };
}

export function estimates({ counts, wins, fixedValues }) {
    if (fixedValues) return fixedValues;
    return counts.map((count, index) => count ? wins[index] / count : null);
}

export function leaders(frame) {
    const values = estimates(frame);
    return MACHINES.map((_, index) => index).filter((index) => values[index] === Math.max(...values));
}

export function pull(previous, arm, reason, reward) {
    const counts = [...previous.counts];
    const wins = [...previous.wins];
    counts[arm]++;
    wins[arm] += reward;
    return { counts, wins, arm, reason, reward, score: previous.score + reward };
}

// 不把真實機率或本次獎勵傳給策略，避免決策偷看答案。
export function choose(strategy, epsilon, frame, exploreDraw, choiceDraw) {
    if (strategy === "random") return [Math.floor(choiceDraw * 3), "random"];
    const untried = frame.counts.indexOf(0);
    if (untried !== -1) return [untried, "first"];
    if (strategy === "epsilon" && exploreDraw < epsilon) return [Math.floor(choiceDraw * 3), "explore"];
    const best = leaders(frame);
    return [best[Math.floor(choiceDraw * best.length)], "exploit"];
}

// 15+ 先用每台第一次的獎勵初始化，再讓每筆新資料占固定比重。
export function updateValue(previous, reward, alpha) {
    if (previous === null) return reward;
    return previous + alpha * (reward - previous);
}

export function run(rounds, strategy, epsilon, alpha = null) {
    const frames = [initialFrame()];
    for (const turn of rounds) {
        const previous = frames.at(-1);
        const [arm, reason] = choose(strategy, epsilon, previous, turn.exploreDraw, turn.choiceDraw);
        const frame = pull(previous, arm, reason, turn.rewards[arm]);
        if (alpha !== null) {
            frame.fixedValues = [...estimates(previous)];
            frame.fixedValues[arm] = updateValue(frame.fixedValues[arm], frame.reward, alpha);
        }
        frames.push(frame);
    }
    return frames;
}

// 先訓練滿 100 次，再拿獨立的獎勵序列測試固定選擇。展示不再更新策略。
export function demonstration(seed, rounds, training) {
    const [arm] = leaders(training.at(-1));
    const random = draws(seed + 1000000);
    const frames = [initialFrame()];
    for (const turn of rounds) {
        const rewards = turn.rates.map((rate) => Number(random() < rate));
        frames.push(pull(frames.at(-1), arm, "fixed", rewards[arm]));
    }
    return frames;
}
