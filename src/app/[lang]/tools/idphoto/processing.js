import { useEffect, useState } from "react";
import { removePhotoBackground, removeSolidBackground } from "./matting";
import { exportPhoto } from "./export";
import { renderPhoto, settings } from "./logic";

export function useCutout(image, method, tolerance) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState({});
  useEffect(() => {
    if (!method) return;
    let active = true;
    const update = (changes) => {
      if (active) setState({ method, tolerance, attempt, ...changes });
    };
    const timer = setTimeout(async () => {
      try {
        const canvas = method === "ai"
          ? await removePhotoBackground(image, progress => update({ progress }))
          : removeSolidBackground(image, tolerance);
        update({ canvas, token: Symbol() });
      } catch {
        update({ error: method === "ai" ? "aiError" : "solidError" });
      }
    }, 150);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [image, method, tolerance, attempt]);
  if (state.method !== method || state.tolerance !== tolerance || state.attempt !== attempt) return {};
  return { ...state, retry: () => setAttempt(n => n + 1) };
}

// Encode one version at a time. Never present an earlier crop or mask as the
// result of a new setting, even if it finishes after the user edits it.
export function useOutputs(image, cutout, specs) {
  const [results, setResults] = useState({});
  const rows = specs.map(spec => {
    const input = spec.color ? cutout.canvas : image;
    const output = settings(spec, image);
    const item = results[spec.id];
    const token = spec.color ? cutout.token : image;
    const result = item?.spec === spec && item.token === token ? item.result : null;
    const error = output.error || (spec.color && cutout.error) || result?.error;
    return { spec, output, result, input, token, error };
  });
  const next = rows.find(row => row.input && !row.error && !row.result);
  const spec = next?.spec;
  const input = next?.input;
  const token = next?.token;
  useEffect(() => {
    if (!input) return;
    let active = true;
    const timer = setTimeout(async () => {
      const canvas = document.createElement("canvas");
      let result;
      try {
        const output = settings(spec, image);
        renderPhoto(canvas, input, output, spec);
        result = await exportPhoto(canvas, output);
      } catch {
        result = { error: "exportError" };
      } finally {
        canvas.width = 0;
      }
      if (active) setResults(prev => ({ ...prev, [spec.id]: { spec, token, result } }));
    }, 220);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [spec, input, image, token]);
  return rows;
}
