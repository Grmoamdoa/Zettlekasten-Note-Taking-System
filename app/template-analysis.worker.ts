import { analyzeRasterPixels, RasterPixels, SourceSize } from "./template-analysis";

self.addEventListener("message", (event: MessageEvent<{ pixels: RasterPixels; source: SourceSize }>) => {
  self.postMessage({ type: "progress", value: .35 });
  const analysis = analyzeRasterPixels(event.data.pixels, event.data.source);
  self.postMessage({ type: "progress", value: 1 });
  self.postMessage({ type: "result", suggestions: analysis.suggestions, guides: analysis.guides });
});
