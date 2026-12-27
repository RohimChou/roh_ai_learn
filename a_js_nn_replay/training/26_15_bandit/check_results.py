"""驗證三種策略，並用 Node.js 核對網頁與 Python 每一步的選擇及得分。"""
import json
import subprocess
from pathlib import Path

from main import STRATEGIES, demonstration, environment, run, trained_arm


def check_rules():
    for seed in range(1, 101):
        stable = environment(seed, False)
        changed = environment(seed, True)
        assert stable[:50] == changed[:50]
        assert sorted(stable[0].rates) == [0.2, 0.45, 0.8]
        assert changed[49].rates.index(0.8) == changed[50].rates.index(0.2)
        assert changed[49].rates.index(0.2) == changed[50].rates.index(0.8)
        for rounds in (stable, changed):
            greedy = run(rounds, "greedy")
            assert greedy == run(rounds, "epsilon", 0)
            assert [row[0] for row in greedy[:3]] == [0, 1, 2]
            assert all(row[1] == "explore" for row in run(rounds, "epsilon", 1)[3:])
            for strategy in STRATEGIES:
                history = run(rounds, strategy)
                assert len(history) == 100
                assert history[-1][-1] == sum(row[2] for row in history)
                assert all(turn.rewards[row[0]] == row[2] for turn, row in zip(rounds, history))
                fixed = trained_arm(history)
                assert all(row[0] == fixed for row in demonstration(seed, rounds, history))


def check_browser_model():
    # 不只比總分，否則兩版即使選了不同機台也可能剛好同分。
    cases = [(seed, swap, strategy, epsilon)
             for seed in (1, 15, 38, 1000000) for swap in (False, True)
             for strategy in STRATEGIES for epsilon in (0, 0.2, 1)]
    script = """
        import { environment, run, demonstration } from './js/bandit/model.js';
        const records = frames => frames.slice(1).map(({arm, reason, reward, score}) => [arm, reason, reward, score]);
        const results = JSON.parse(process.argv[1]).map(([seed, swap, strategy, epsilon]) => {
            const rounds = environment(seed, swap);
            const history = run(rounds, strategy, epsilon);
            return [records(history), records(demonstration(seed, rounds, history))];
        });
        console.log(JSON.stringify(results));
    """
    output = subprocess.check_output(
        ["node", "--input-type=module", "-e", script, json.dumps(cases)], cwd=Path(__file__).resolve().parents[2]
    )
    for case, (training, demo) in zip(cases, json.loads(output), strict=True):
        seed, swap, strategy, epsilon = case
        rounds = environment(seed, swap)
        history = run(rounds, strategy, epsilon)
        assert list(map(tuple, training)) == history, case
        assert list(map(tuple, demo)) == demonstration(seed, rounds, history), case
    print(f"Python 和網頁在 {len(cases)} 組設定的訓練與展示中，每一步的結果都相同。")


if __name__ == "__main__":
    check_rules()
    check_browser_model()
