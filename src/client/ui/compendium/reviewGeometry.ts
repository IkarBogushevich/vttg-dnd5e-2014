// Each mounted card has its own row. Measuring the common scroller's
// scrollWidth would blame every card for one wide neighbour.
export function reviewGeometry(row?: HTMLElement) {
  const frame = row?.querySelector<HTMLElement>('[data-card-review]');
  const body = frame?.querySelector<HTMLElement>('[data-review-body]');
  const width = body?.clientWidth ?? 0;
  const availableWidth = row?.clientWidth ?? 0;
  const frameWidth = frame?.offsetWidth ?? 0;
  // A scrollable table inside the body is fine. The title, body and frame
  // themselves must fit the visible row, even if the body fits the frame.
  const overflow = Math.max(
    0,
    frameWidth - availableWidth,
    (row?.scrollWidth ?? 0) - availableWidth,
    (frame?.scrollWidth ?? 0) - (frame?.clientWidth ?? 0),
    (body?.scrollWidth ?? 0) - width,
  );
  return { body, width, availableWidth, frameWidth, overflow };
}
