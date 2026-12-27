"""核對房間、決策、逐格更新、訓練後展示和筆記算例。"""
import json
import subprocess
from pathlib import Path

from main import RATES, bandit, experiment, rounds


def check_rules():
    # 每間各半。甲只能比較整體平均，乙可以先在每間選最好的機台。
    assert max(sum(column) / 2 for column in zip(*RATES)) * 100 == 50
    assert sum(max(row) for row in RATES) / 2 * 100 == 80
    for seed in range(1, 101):
        turns = rounds(seed)
        test_turns = rounds(seed + 1000000)
        for separate, (training, demo) in enumerate(experiment(seed)):
            counts = [[0] * 3 for _ in range(1 + separate)]
            wins = [[0] * 3 for _ in range(1 + separate)]
            score = 0
            for (room, rewards, ticket, _), result in zip(turns, training, strict=True):
                index, arm, reason, reward, total, rows = result
                assert index == (room if separate else 0)
                if 0 in counts[index]:
                    assert reason == "first" and arm == counts[index].index(0)
                elif ticket < 0.2:
                    assert reason == "explore"
                else:
                    rates = [won / pulled for won, pulled in zip(wins[index], counts[index])]
                    assert reason == "exploit" and rates[arm] == max(rates)
                assert reward == rewards[arm]
                counts[index][arm] += 1
                wins[index][arm] += reward
                score += reward
                assert score == total
                assert rows == [[count, won] for count, won in zip(counts, wins)]
            score = 0
            for (room, rewards, _, _), result in zip(test_turns, demo, strict=True):
                index, arm, reason, reward, total, rows = result
                assert rows == training[-1][-1] and index == (room if separate else 0)
                assert reason == "fixed" and reward == rewards[arm]
                rates = [won / count if count else -1 for won, count in zip(wins[index], counts[index])]
                assert arm == rates.index(max(rates))
                score += reward
                assert total == score
            assert len(training) == len(demo) == bandit.PULLS


def check_examples():
    (shared, _), (separate, demo) = experiment(16)
    assert rounds(16)[14][0] == 0
    assert shared[13][-1] == [[[7, 4, 3], [4, 3, 1]]]
    assert shared[14][:4] == [0, 1, "exploit", 0]
    assert separate[13][-1] == [[[4, 3, 2], [3, 2, 0]], [[1, 3, 1], [0, 2, 0]]]
    assert separate[14][:4] == [0, 0, "exploit", 1]
    assert separate[14][-1][0] == [[5, 3, 2], [4, 2, 0]]
    assert separate[-1][-1][1] == [[5, 39, 3], [2, 22, 1]]
    assert {row[1] for row in demo if row[0] == 1} == {1}
    _, (separate, demo) = experiment(17)
    assert [column[2] for column in separate[-1][-1][1]] == [36, 27]
    assert {row[1] for row in demo if row[0] == 1} == {2}


def check_web():
    seeds = [*range(1, 101), 1000000]
    script = """
        import { experiment } from "./js/bandit/rooms-model.js";
        const records = frames => frames.slice(1).map(({index, arm, reason, reward, score, rows}) =>
            [index, arm, reason, reward, score, rows.map(row => [row.counts, row.wins])]);
        for (const seed of JSON.parse(process.argv[1])) {
            const {learn, demo} = experiment(seed);
            console.log(JSON.stringify([learn, demo].map(phase => [
                phase.turns.map(turn => [turn.room, turn.rewards]),
                records(phase.shared), records(phase.separate),
            ])));
        }
    """
    output = subprocess.check_output(
        ["node", "--input-type=module", "-e", script, json.dumps(seeds)], cwd=Path(__file__).resolve().parents[2]
    )
    for seed, line in zip(seeds, output.splitlines(), strict=True):
        shared, separate = experiment(seed)
        for phase, (turns, first, second) in enumerate(json.loads(line)):
            assert turns == [[room, rewards] for room, rewards, *_ in rounds(seed + phase * 1000000)]
            assert first == shared[phase] and second == separate[phase], (seed, phase)
    print(f"第 16A 題的算例通過驗證。Python 和網頁在 {len(seeds)} 場的訓練與展示逐格吻合。")


if __name__ == "__main__":
    check_rules()
    check_examples()
    check_web()
