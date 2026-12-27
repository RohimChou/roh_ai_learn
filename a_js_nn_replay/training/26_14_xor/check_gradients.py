"""用有限差分（finite difference）逐一檢查兩版的參數，再核對重播的四個角。"""
import numpy as np

from main import ANSWERS, EPOCHS, gradients, initial_parameters, loss, train


def check_gradients(has_hidden):
    parameters = initial_parameters(has_hidden)
    average = np.mean([gradients(parameters, answer) for answer in ANSWERS], axis=0)
    numerical = np.zeros_like(parameters)
    for index in np.ndindex(parameters.shape):
        delta = np.zeros_like(parameters)
        delta[index] = 1e-5
        numerical[index] = (loss(parameters + delta) - loss(parameters - delta)) / 2e-5
    np.testing.assert_allclose(average, numerical, rtol=0, atol=1e-9)
    print(f"{parameters.size} 個參數的梯度都通過檢查，最大差距為 {np.max(np.abs(average - numerical)):.2g}。")


def check_predictions(has_hidden):
    recorder = train(has_hidden)
    frame = recorder.frames[-1]
    assert frame["epoch"] == EPOCHS

    # 用重播存下的四位小數重新計算，避免四捨五入改變最後的答案。
    def unpack(neuron):
        return neuron["weights"], neuron["bias"]

    layers = [[unpack(neuron) for neuron in layer] for layer in frame["layers"]]
    probabilities = [recorder._predict(layers, unpack(frame["output"]), sample) for sample in recorder.samples]
    if has_hidden:
        assert [int(value > 0.5) for value in probabilities] == [0, 1, 1, 0]
    else:
        np.testing.assert_allclose(probabilities, 0.5, atol=1e-4)


if __name__ == "__main__":
    for has_hidden in (False, True):
        check_gradients(has_hidden)
        check_predictions(has_hidden)
