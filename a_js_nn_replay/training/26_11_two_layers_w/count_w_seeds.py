"""統計不同形狀的網路, 有多少個 seed 學得會 W。main.py 說明區的表格就是用這支跑出來的

用法: uv run a_js_nn_replay/training/26_11_two_layers_w/count_w_seeds.py 3 4 8 2+2   # 後面放想比的形狀, 2+2 是兩層各 2 顆
"""
import sys
from multiprocessing import Pool

from main import EPOCHS, create_network, mean_squared_error, train_one_epoch

SEED_COUNT = 150
LEARNED_MSE = 0.001   # MSE 低於這個就算學會


def final_mse(layer_sizes, seed):
    """用這個 seed 的起點訓練到底, 回傳最後的 MSE"""
    layers, out = create_network(layer_sizes, seed)
    for _ in range(EPOCHS):
        train_one_epoch(layers, out)
    return mean_squared_error(layers, out)


if __name__ == "__main__":
    with Pool() as pool:   # 每個 seed 互不相干, 分給多個 CPU 核心同時跑
        for shape in sys.argv[1:]:
            layer_sizes = [int(size) for size in shape.split("+")]
            losses = pool.starmap(final_mse, [(layer_sizes, seed) for seed in range(SEED_COUNT)])
            learned = [seed for seed, loss in enumerate(losses) if loss < LEARNED_MSE]
            print(f"{shape}: {len(learned)} / {SEED_COUNT} 學會, 例: seed {learned[:8]}")
