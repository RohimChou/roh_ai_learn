"""比較 4、8、16 顆, 折點平均放、擠在左邊、隨機, 哪一種學得好。看的是驗證 MSE (沒看過的資料)

用法: uv run a_js_nn_replay/training/26_09_sin/compare_settings.py
"""
import random
from multiprocessing import Pool
from statistics import median

from main import (
    FIXED_EPOCHS, FREE_EPOCHS, STEP_SIZE, TRAINING_DATA, VALIDATION_DATA,
    create_neurons, mean_squared_error, place_folds, straight_line_error, train_one,
)
from Neuron import Neuron

COUNTS = [4, 8, 16]
SEEDS = range(5)


def train(hidden_neurons, out_neuron, epochs, learn_folds):
    for _ in range(epochs):
        for ans in TRAINING_DATA:
            train_one(hidden_neurons, out_neuron, ans, STEP_SIZE, learn_folds)
    return mean_squared_error(hidden_neurons, out_neuron, VALIDATION_DATA)


def run_placed(count, placement):
    """先固定折點、再放開, 回傳兩段結束時的誤差"""
    network = create_neurons(place_folds(count, placement))
    return train(*network, FIXED_EPOCHS, learn_folds=False), train(*network, FREE_EPOCHS, learn_folds=True)


def run_random(count, seed):
    """全部隨機, 從頭到尾都一起學。總 epoch 數跟上面一樣, 比較才公平"""
    random.seed(seed)
    hidden_neurons = [Neuron([random.uniform(-1, 1)], random.uniform(-1, 1)) for _ in range(count)]
    out_neuron = Neuron([random.uniform(-1, 1) for _ in range(count)], 0.0)
    return train(hidden_neurons, out_neuron, FIXED_EPOCHS + FREE_EPOCHS, learn_folds=True)


if __name__ == "__main__":
    with Pool() as pool:   # 每組互不相干, 分給多個 CPU 核心同時跑
        placed = pool.starmap(run_placed, [(count, placement) for count in COUNTS for placement in ("even", "left")])
        randoms = pool.starmap(run_random, [(count, seed) for count in COUNTS for seed in SEEDS])

    print(f"只畫一條直線: {straight_line_error():.5f}\n")
    print("顆數 | 平均放: 固定 → 放開   | 擠左邊: 固定 → 放開   | 隨機 5 個 seed: 最好 / 中位數 / 最差")
    for i, count in enumerate(COUNTS):
        (even_fixed, even_free), (left_fixed, left_free) = placed[i * 2], placed[i * 2 + 1]
        errors = randoms[i * len(SEEDS):(i + 1) * len(SEEDS)]
        print(f"{count:>4} | {even_fixed:.5f} → {even_free:.5f}   | {left_fixed:.5f} → {left_free:.5f}   | "
              f"{min(errors):.5f} / {median(errors):.5f} / {max(errors):.5f}")
