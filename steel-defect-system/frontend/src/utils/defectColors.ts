export const CLASS_NAMES = [
  "crazing",
  "inclusion",
  "patches",
  "pitted_surface",
  "rolled-in_scale",
  "scratches",
];
const CLASS_COLORS = ["#ff4d4f", "#52c41a", "#1890ff", "#faad14", "#722ed1", "#13c2c2"];

export function classToIndex(className: string): number {
  const i = CLASS_NAMES.indexOf(className);
  return i >= 0 ? i : 0;
}

export function colorForIndex(index: number): string {
  return CLASS_COLORS[index % CLASS_COLORS.length];
}
