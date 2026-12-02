export interface FloatingPosition {
  placement?: "editor" | "right";
  dock?: "left" | "right";
  fractionY?: number;
  relative?: boolean;
  x: number;
  y: number;
  fixed?: boolean;
  width?: number;
}

interface EditorBounds {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

interface ViewportSize {
  width: number;
  height: number;
}

export function clampFloatingPoint(
  x: number,
  y: number,
  size: ViewportSize,
  viewport: ViewportSize,
) {
  return {
    x: Math.max(8, Math.min(x, viewport.width - size.width - 8)),
    y: Math.max(8, Math.min(y, viewport.height - size.height - 8)),
  };
}

/** Prefer the gutter outside the editor so the site's own slash menu stays visible. */
export function slashMenuLayout(
  editor: EditorBounds,
  viewport: ViewportSize,
  contentHeight: number,
  saved?: FloatingPosition,
  minimumHeight = 44,
) {
  const gap = 12;
  const leftRoom = editor.left - gap - 8;
  const rightRoom = viewport.width - editor.right - gap - 8;
  const side = leftRoom >= 240 ? "left" : rightRoom >= 240 ? "right" : "edge";
  const preferredWidth = saved?.width ?? (side === "edge" ? 300 : 360);
  const width = Math.max(
    1,
    Math.min(
      preferredWidth,
      360,
      viewport.width - 16,
      !saved && side !== "edge" ? (side === "left" ? leftRoom : rightRoom) : 360,
    ),
  );
  let height = Math.max(1, Math.min(contentHeight, 420, viewport.height - 16));
  let x: number;
  let y: number;
  if (saved) {
    x = saved.fixed ? saved.x : editor.left + saved.x;
    y = saved.fixed ? saved.y : editor.top + saved.y;
  } else if (side !== "edge") {
    x = side === "left" ? editor.left - gap - width : editor.right + gap;
    y = editor.bottom - height;
  } else {
    // On narrow screens keep the menu on the far left, above/below the editor.
    const above = editor.top - gap - 8;
    const below = viewport.height - editor.bottom - gap - 8;
    const useBelow = below >= height || below > above;
    height = Math.min(height, Math.max(minimumHeight, useBelow ? below : above));
    x = 8;
    y = useBelow ? editor.bottom + gap : editor.top - gap - height;
  }
  return { ...clampFloatingPoint(x, y, { width, height }, viewport), width, height };
}
