// 讀取 data/ 底下的 JSON (由 training/training_recorder.py 產生)
import { addInputInfo } from "./inputs.js";

// no-cache: 每次都跟 server 確認有沒有新版, 重新訓練後重新整理就看得到
const FETCH_OPTIONS = { cache: "no-cache" };

/** 讀取一個練習的訓練紀錄: data/<name>.json */
export async function loadTrainingHistory(name) {
    const url = `data/${encodeURIComponent(name)}.json`;
    const response = await fetch(url, FETCH_OPTIONS);
    if (!response.ok) {
        throw new Error(`讀不到 ${url}（HTTP ${response.status}）`);
    }
    return addInputInfo(await response.json());
}

/** 讀取所有練習的清單 [{ name, title }]。沒有清單時回傳空的, 不影響播放 */
export async function loadDatasets() {
    const response = await fetch("data/index.json", FETCH_OPTIONS);
    return response.ok ? response.json() : [];
}
