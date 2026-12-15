"""換 10 組不同的雜訊各訓練一次, 看「練太久會變差」是不是只是剛好

用法: uv run a_js_nn_replay/training/26_10_overfitting/compare_seeds.py
"""
import copy
from multiprocessing import Pool
from statistics import mean

from main import CHECK_EVERY, EPOCHS, STEP_SIZE, create_data, create_neurons, mean_squared_error, train_one

COUNTS = [4, 16]
SEEDS = range(10)


def run(count, seed):
    """回傳 (停在驗證最低時的測試 MSE, 練到最後的測試 MSE, 最低的是第幾個 epoch)"""
    training_data, validation_data, test_data = create_data(seed)
    network = create_neurons(count)
    best_error, best_epoch, best_network = float("inf"), 0, None
    for epoch in range(1, EPOCHS + 1):
        for ans in training_data:
            train_one(*network, ans, STEP_SIZE)
        if epoch % CHECK_EVERY == 0:
            error = mean_squared_error(*network, validation_data)
            if error < best_error:
                best_error, best_epoch, best_network = error, epoch, copy.deepcopy(network)
    return mean_squared_error(*best_network, test_data), mean_squared_error(*network, test_data), best_epoch


if __name__ == "__main__":
    with Pool() as pool:   # 每組互不相干, 分給多個 CPU 核心同時跑
        results = pool.starmap(run, [(count, seed) for count in COUNTS for seed in SEEDS])

    for i, count in enumerate(COUNTS):
        group = results[i * len(SEEDS):(i + 1) * len(SEEDS)]
        print(f"\n{count} 顆, 測試 MSE")
        for seed, (stopped, final, epoch) in zip(SEEDS, group):
            print(f"  seed {seed}: 停在第 {epoch:>4} 個 epoch {stopped:.4f}   練到最後 {final:.4f}   變成 {final / stopped:.1f} 倍")
        print(f"  平均: 提早停 {mean(r[0] for r in group):.4f}   練到最後 {mean(r[1] for r in group):.4f}")
