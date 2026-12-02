export function reorderById<T extends { id: string }>(
  items: T[],
  sourceId: string,
  targetId: string,
  placement: "before" | "after" = "before",
): T[] {
  if (sourceId === targetId) return items;
  const source = items.find((item) => item.id === sourceId);
  if (!source || !items.some((item) => item.id === targetId)) return items;

  const next = items.filter((item) => item.id !== sourceId);
  const targetIndex = next.findIndex((item) => item.id === targetId);
  next.splice(targetIndex + (placement === "after" ? 1 : 0), 0, source);
  return next;
}
