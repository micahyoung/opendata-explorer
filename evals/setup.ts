import { beforeAll } from "vitest";
import { initLocalModel } from "../src/lib/ai/localModel/engineClient";
import { useModelStatus } from "../src/lib/ai/localModel/modelStatus";
import { seedModelCache } from "./weights/seed";

/** Seeds the browser cache from evals/.weights, then loads the cached model once per file. Anything the directory lacks is not downloaded here: do that from the app on this origin. */
beforeAll(async () => {
  // Bootstrap: fill this browser's model cache from evals/.weights (gitignored) before anything tries to download.
  await seedModelCache("qwen-fp16");
  await initLocalModel();
  await new Promise<void>((resolve, reject) => {
    const check = () => {
      const { phase, message } = useModelStatus.getState();
      if (phase === "ready") return resolve();
      if (phase === "idle") return reject(new Error(`The model is not cached for ${location.origin}. Download it from the app on this origin first.`));
      if (phase === "unsupported" || phase === "error") return reject(new Error(`Model ${phase}: ${message ?? ""}`));
    };
    useModelStatus.subscribe(check);
    check();
  });
});
