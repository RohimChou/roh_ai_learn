"""用手算的九步核對網頁實際讀取的重播。"""
import json

from main import OUTPUT, experiment, update_value

data = json.loads(OUTPUT.read_text(encoding="utf-8"))
assert data == experiment()
assert update_value(2, 1, 10, 0.9, 0.5) == 6
for method, model in data.items():
    second, start = (9, 8.1) if method == "future" else (0, 0)
    expected = [[0, 0, 0]] * 2 + [[0, 0, 10]] * 2 + [[0, second, 10]] * 2 + [[start, second, 10]] * 3
    previous = [0, 0, 0]
    for mode, snapshots in (("learn", expected), ("demo", [expected[-1]] * 3)):
        for index, (frame, snapshot) in enumerate(zip(model[mode], snapshots, strict=True)):
            position = index % 3
            assert frame["episode"] == index // 3 + 1
            assert frame["position"] == position
            assert frame["reward"] == (10 if position == 2 else 0)
            assert frame["following"] == (None if position == 2 else previous[position + 1])
            assert frame["before"] == previous
            assert frame["after"] == snapshot
            previous = snapshot
print("兩種方法的 18 步學習與 6 步展示都符合手算結果。")
