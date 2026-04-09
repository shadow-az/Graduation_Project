import axios from "axios";
import type {
  AuthUser,
  Batch,
  BatchImagesResponse,
  BatchListResponse,
  BatchStatsResponse,
  DetectResponse,
  HistoryQueryParams,
  HistoryResponse,
  ModelListResponse,
  RecordBookItem,
  RecordBookListResponse,
  StatisticsResponse,
} from "../types";
import { getAccessToken } from "../contexts/AuthContext";

const api = axios.create({
  baseURL: "/api",
  timeout: 60000,
  headers: { "Content-Type": "application/json" },
});

api.interceptors.request.use((config) => {
  const token = getAccessToken();
  if (token) {
    config.headers = {
      ...config.headers,
      Authorization: `Bearer ${token}`,
    };
  }
  return config;
});

export async function detectImage(file: File, modelKey?: string, batchId?: number): Promise<DetectResponse> {
  const formData = new FormData();
  formData.append("image", file);
  if (modelKey) formData.append("model_key", modelKey);
  if (typeof batchId === "number") formData.append("batch_id", String(batchId));
  const { data } = await api.post<DetectResponse>("/detect/", formData, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return data;
}

export async function getModels(): Promise<ModelListResponse> {
  const { data } = await api.get<ModelListResponse>("/models/");
  return data;
}

export async function getHistory(params?: HistoryQueryParams): Promise<HistoryResponse> {
  const { data } = await api.get<HistoryResponse>("/history/", { params });
  return data;
}

export async function deleteHistory(id: number): Promise<void> {
  await api.delete("/history/", { params: { id } });
}

export async function bulkDeleteHistory(ids: number[]): Promise<{ deleted: number }> {
  const { data } = await api.delete<{ deleted: number }>("/history/", { data: { ids } });
  return data;
}

export async function getStatistics(): Promise<StatisticsResponse> {
  const { data } = await api.get<StatisticsResponse>("/statistics/");
  return data;
}

export async function getUsers(): Promise<AuthUser[]> {
  const { data } = await api.get<AuthUser[]>("/auth/users/");
  return data;
}

export async function getRecordBook(): Promise<RecordBookListResponse> {
  const { data } = await api.get<RecordBookListResponse>("/recordbook/");
  return data;
}

export async function getRecordBookFiltered(params?: { defect_type?: string }): Promise<RecordBookListResponse> {
  const { data } = await api.get<RecordBookListResponse>("/recordbook/", { params });
  return data;
}

export async function addToRecordBook(imageId: number): Promise<RecordBookItem> {
  const { data } = await api.post<RecordBookItem>("/recordbook/", { image_id: imageId });
  return data;
}

export async function deleteRecordBookItem(id: number): Promise<void> {
  await api.delete("/recordbook/", { params: { id } });
}

export async function getBatches(): Promise<BatchListResponse> {
  const { data } = await api.get<BatchListResponse>("/batches/");
  return data;
}

export async function createBatch(payload: { name: string; note?: string }): Promise<Batch> {
  const { data } = await api.post<Batch>("/batches/", payload);
  return data;
}

export async function deleteBatch(batchId: number): Promise<void> {
  await api.delete(`/batches/${batchId}/`);
}

export async function getBatchStats(batchId: number): Promise<BatchStatsResponse> {
  const { data } = await api.get<BatchStatsResponse>(`/batches/${batchId}/stats/`);
  return data;
}

export async function getBatchImages(batchId: number, params?: { only_defect?: boolean }): Promise<BatchImagesResponse> {
  const { data } = await api.get<BatchImagesResponse>(`/batches/${batchId}/images/`, {
    params: params?.only_defect ? { only_defect: true } : undefined,
  });
  return data;
}

export default api;
