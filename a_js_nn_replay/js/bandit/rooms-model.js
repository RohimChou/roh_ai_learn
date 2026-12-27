import { choose, draws, initialFrame, leaders, pull, PULLS } from "./model.js";

export const ROOMS = ["紅房", "藍房"];
export const RATES = [[0.8, 0.45, 0.2], [0.2, 0.45, 0.8]];

// 先抽房間再選台。兩個模型共用每一步的抽籤和各台的潛在結果。
export function roomRounds(seed) {
    const random = draws(seed);
    random();
    return Array.from({ length: PULLS }, () => {
        const room = Math.floor(random() * 2);
        return {
            room,
            rewards: RATES[room].map((rate) => Number(random() < rate)),
            exploreDraw: random(),
            choiceDraw: random(),
        };
    });
}

export function start(separate) {
    return { rows: separate ? ROOMS.map(initialFrame) : [initialFrame()], score: 0 };
}

// 換房時只切換讀取的那一列。每一步只複製被更新的列，保留之前的畫面。
export function record(previous, turn, arm, reason) {
    const rows = [...previous.rows];
    const index = rows.length === 1 ? 0 : turn.room;
    const reward = turn.rewards[arm];
    rows[index] = pull(rows[index], arm, reason, reward);
    return { rows, index, arm, reason, reward, score: previous.score + reward };
}

export function train(turns, separate) {
    const frames = [start(separate)];
    for (const turn of turns) {
        const previous = frames.at(-1);
        const row = previous.rows[separate ? turn.room : 0];
        const [arm, reason] = choose("epsilon", 0.2, row, turn.exploreDraw, turn.choiceDraw);
        frames.push(record(previous, turn, arm, reason));
    }
    return frames;
}

// 展示時保留訓練完成的表。另開一場，選台只查表，分數從零開始。
export function testPolicy(turns, trained) {
    const { rows } = trained;
    const frames = [{ rows, score: 0 }];
    for (const turn of turns) {
        const index = rows.length === 1 ? 0 : turn.room;
        const [arm] = leaders(rows[index]);
        const reward = turn.rewards[arm];
        frames.push({ rows, index, arm, reason: "fixed", reward, score: frames.at(-1).score + reward });
    }
    return frames;
}

export function experiment(seed) {
    const learn = { turns: roomRounds(seed) };
    const demo = { turns: roomRounds(seed + 1000000) };
    for (const key of ["shared", "separate"]) {
        learn[key] = train(learn.turns, key === "separate");
        demo[key] = testPolicy(demo.turns, learn[key].at(-1));
    }
    return { learn, demo };
}
