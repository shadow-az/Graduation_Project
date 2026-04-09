import { createContext, useContext, useState, useCallback, type ReactNode } from "react";
import type { DetectionResult } from "../types";

export interface BatchPreviewItem {
  name: string;
  previewUrl: string;
  isResultImagePath: boolean;
  detections: DetectionResult[];
  inferenceTimeMs: number | null;
}

export interface LastDetectionState {
  /** 结果图 URL（后端路径如 /media/results/xxx 或 blob URL） */
  previewUrl: string | null;
  /** 是否为后端结果图（稳定 URL，可持久化） */
  isResultImagePath: boolean;
  detections: DetectionResult[];
  inferenceTimeMs: number | null;
  /** 批量检测缓存（仅保存后端稳定 URL 的结果图，避免 blob URL 失效） */
  batchResults: BatchPreviewItem[];
  activeIndex: number;
}

const initialState: LastDetectionState = {
  previewUrl: null,
  isResultImagePath: false,
  detections: [],
  inferenceTimeMs: null,
  batchResults: [],
  activeIndex: 0,
};

const DetectionResultContext = createContext<{
  lastResult: LastDetectionState;
  setLastResult: (state: LastDetectionState) => void;
  clearLastResult: () => void;
}>({
  lastResult: initialState,
  setLastResult: () => {},
  clearLastResult: () => {},
});

export function DetectionResultProvider({ children }: { children: ReactNode }) {
  const [lastResult, setLastResultState] = useState<LastDetectionState>(initialState);

  const setLastResult = useCallback((state: LastDetectionState) => {
    setLastResultState(state);
  }, []);

  const clearLastResult = useCallback(() => {
    setLastResultState(initialState);
  }, []);

  return (
    <DetectionResultContext.Provider
      value={{ lastResult, setLastResult, clearLastResult }}
    >
      {children}
    </DetectionResultContext.Provider>
  );
}

export function useDetectionResult() {
  return useContext(DetectionResultContext);
}
