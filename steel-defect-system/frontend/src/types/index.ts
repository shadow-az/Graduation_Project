/** 单条检测结果 */
export interface DetectionResult {
  class: string;
  confidence: number;
  bbox: number[];
}

/** 检测 API 响应 */
export interface DetectResponse {
  detections: DetectionResult[];
  result_image_path?: string;
  inference_time_ms?: number;
  image_id?: number;
}

export interface DefectDetail {
  id: number;
  detection_image_id?: number | null;
  image_path?: string | null;
  original_image_path?: string | null;
  result_image_path?: string | null;
  defect_type: string;
  confidence: number;
  bbox: number[];
  created_at: string;
}

/** 历史/记录册中的图片级记录 */
export interface DetectionRecord {
  id: number;
  image_id: number;
  image_path: string;
  original_image_path?: string | null;
  result_image_path?: string | null;
  batch_id?: number | null;
  batch_name?: string | null;
  batch_created_by?: string | null;
  user_id?: number | null;
  username?: string | null;
  model_key?: string;
  inference_time_ms?: number | null;
  defect_count: number;
  created_at: string;
  defects: DefectDetail[];
  primary_defect_type?: string | null;
  primary_confidence?: number | null;
  primary_bbox?: number[] | null;
  batch?: Batch | null;
}

export interface HistoryResponse {
  count: number;
  page: number;
  page_size: number;
  auto_deleted?: number;
  results: DetectionRecord[];
}

export interface StatisticsResponse {
  total_detections: number;
  last7d_detections?: number;
  by_defect_type: { defect_type: string; count: number }[];
  by_defect_type_7d?: { defect_type: string; count: number }[];
}

export interface AuthUser {
  id: number;
  username: string;
  is_staff: boolean;
}

export interface HistoryQueryParams {
  defect_type?: string;
  batch_id?: number;
  user_id?: number;
  username?: string;
  page?: number;
  page_size?: number;
}

export interface AuthResponse {
  access: string;
  refresh: string;
  user: AuthUser;
}

export interface ModelInfo {
  key: string;
  path: string;
}

export interface ModelListResponse {
  models: ModelInfo[];
}

export interface RecordBookItem {
  id: number;
  image: DetectionRecord;
  created_at: string;
}

export interface RecordBookListResponse {
  results: RecordBookItem[];
}

export interface Batch {
  id: number;
  name: string;
  note?: string;
  created_at: string;
  created_by_id?: number | null;
  created_by_username?: string | null;
}

export interface BatchListResponse {
  results: Batch[];
}

export interface BatchStatsResponse {
  batch_id: number;
  total_images: number;
  defect_images: number;
  ok_images: number;
  yield_rate: number;
  last7_total_images: number;
  last7_defect_images: number;
  by_defect_type: { defect_type: string; count: number }[];
}

export interface BatchImage extends DetectionRecord {}

export interface BatchImagesResponse {
  results: BatchImage[];
}
