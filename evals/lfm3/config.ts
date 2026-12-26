export const LFM_ID = "onnx-community/LFM3-1.7B-ONNX";
export const LFM_REVISION = "65693412fd6c53fe9bddcebf5e0a99fa08f2a870";
export type LfmDtype = "q4f16" | "fp16";

export function selectModel(value = "qwen-fp16"): "qwen-fp16" | "lfm3-q4f16" | "lfm3-fp16" {
  if (value === "qwen-fp16" || value === "lfm3-q4f16" || value === "lfm3-fp16") return value;
  throw new Error(`Unknown eval model ${value}; use qwen-fp16, lfm3-q4f16, or lfm3-fp16.`);
}
