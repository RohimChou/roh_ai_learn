"""驗證 15+ 兩種更新法和展示，並核對瀏覽器的每一步。"""
import json
import subprocess
from pathlib import Path

from main import bandit, demonstrate, train, update_value


def check_examples():
    value = 0.8
    for _ in range(10):
        value = update_value(value, 0, 0.1)
    assert round(value * 100, 1) == 27.9
    assert round(80 / 110 * 100, 1) == 72.7
    assert update_value(None, 1, 0.1) == 1
    assert update_value(0.2, 1, 1) == 1
    for swap in (True, False):
        for seed in range(1, 101):
            rounds = bandit.environment(seed, swap)
            average = train(rounds)
            assert [tuple(row[:4]) for row in average] == bandit.run(rounds, "epsilon")
            previous = [None] * 3
            for arm, _, reward, _, values in train(rounds, 0.1):
                for i in range(3):
                    if i != arm:
                        assert values[i] == previous[i]
                assert 0 <= values[arm] <= 1
                if previous[arm] is None:
                    assert values[arm] == reward
                else:
                    assert abs(values[arm] - (0.9 * previous[arm] + 0.1 * reward)) < 1e-14
                previous = values


def check_web():
    cases = [(seed, swap, alpha) for seed in (1, 15, 100, 1000000)
             for swap in (False, True) for alpha in (None, 0.05, 0.1, 0.3, 1)]
    script = """
        import { environment, run, demonstration, estimates, updateValue } from "./js/bandit/model.js";
        let value = 0.8;
        for (let i = 0; i < 10; i++) value = updateValue(value, 0, 0.1);
        if ((value * 100).toFixed(1) !== "27.9") throw Error("算例不符");
        const results = JSON.parse(process.argv[1]).map(([seed, swap, alpha]) => {
            const turns = environment(seed, swap);
            const frames = run(turns, "epsilon", 0.2, alpha);
            const demo = demonstration(seed, turns, frames);
            return [
                frames.slice(1).map(f => [f.arm, f.reason, f.reward, f.score, estimates(f)]),
                demo.slice(1).map(f => [f.arm, f.score]),
            ];
        });
        console.log(JSON.stringify(results));
    """
    output = subprocess.check_output(
        ["node", "--input-type=module", "-e", script, json.dumps(cases)], cwd=Path(__file__).resolve().parents[2]
    )
    for case, (training, demo) in zip(cases, json.loads(output), strict=True):
        seed, swap, alpha = case
        rounds = bandit.environment(seed, swap)
        history = train(rounds, alpha)
        assert training == history, case
        assert demo == list(demonstrate(seed, rounds, history)), case
    print(f"第 15+ 題的算例通過驗證。Python 和網頁在 {len(cases)} 組設定下逐步吻合。")


if __name__ == "__main__":
    check_examples()
    check_web()
