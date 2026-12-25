"""Turn the trained encoder into a small int8 ONNX file the browser can run.

Weights keep 7 bits (reduce_range). With 8, some processors overflow and the vectors drift.
evaluate.py then scores this exact file.
"""
import shutil

import torch
from onnxruntime.quantization import QuantType, quantize_dynamic
from transformers import AutoModel, AutoTokenizer

from data import CACHE

OUT = CACHE / "ours_onnx"
SRC = CACHE / "best"


class Encoder(torch.nn.Module):
    def __init__(self, model):
        super().__init__(); self.model = model

    def forward(self, input_ids, attention_mask, token_type_ids):
        return self.model(input_ids=input_ids, attention_mask=attention_mask, token_type_ids=token_type_ids).last_hidden_state


if __name__ == "__main__":
    tok = AutoTokenizer.from_pretrained(SRC); model = AutoModel.from_pretrained(SRC, attn_implementation="eager").eval()
    (OUT / "onnx").mkdir(parents=True, exist_ok=True); full = CACHE / "full.onnx"
    b = tok(["a short answer", "a slightly longer answer about memory"], padding=True, return_tensors="pt")
    names = ["input_ids", "attention_mask", "token_type_ids"]; axes = {n: {0: "batch", 1: "tokens"} for n in names + ["last_hidden_state"]}
    torch.onnx.export(Encoder(model), tuple(b[n] for n in names), str(full), input_names=names, output_names=["last_hidden_state"], dynamic_axes=axes, opset_version=17, dynamo=False)
    small = OUT / "onnx" / "model_quantized.onnx"
    quantize_dynamic(str(full), str(small), weight_type=QuantType.QInt8, extra_options={"MatMulConstBOnly": True}, per_channel=True, reduce_range=True)
    for f in ("tokenizer.json", "tokenizer_config.json", "config.json"):
        shutil.copy(SRC / f, OUT / f)
    print(f"{small.stat().st_size / 1e6:.1f} MB written")
