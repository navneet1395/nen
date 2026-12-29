/**
 * Renders a pixel-art sprite from a string grid. Each char maps to a palette
 * colour; "." (or space) is transparent. Horizontal runs of one colour become a
 * single rect, so a 14x13 sprite costs ~50 nodes instead of ~150.
 */
export function NenSprite({
  grid,
  palette,
  pixel = 8,
  className,
}: {
  grid: readonly string[];
  palette: Record<string, string>;
  /** Size of one sprite pixel, in CSS px. */
  pixel?: number;
  className?: string;
}) {
  const rows = grid.length;
  const cols = Math.max(...grid.map((r) => r.length));
  const rects: React.ReactNode[] = [];

  grid.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const ch = row[x];
      let end = x + 1;
      while (end < row.length && row[end] === ch) end++;
      const fill = palette[ch];
      if (fill) {
        rects.push(
          <rect key={`${x}-${y}`} x={x} y={y} width={end - x + 0.02} height={1.02} fill={fill} />,
        );
      }
      x = end;
    }
  });

  return (
    <svg
      width={cols * pixel}
      height={rows * pixel}
      viewBox={`0 0 ${cols} ${rows}`}
      shapeRendering="crispEdges"
      className={className}
      aria-hidden="true"
    >
      {rects}
    </svg>
  );
}
