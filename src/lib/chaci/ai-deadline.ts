/** Bound UI waits even if a browser-model promise ignores cancellation. */
export async function withAIDeadline<T>(
  work: (signal: AbortSignal) => Promise<T>,
  controller: AbortController,
  timeoutMs = 120_000,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let abort: (() => void) | undefined;
  const cancelled = new Promise<never>((_resolve, reject) => {
    abort = () => reject(controller.signal.reason ?? new Error("AI 任务已取消"));
    controller.signal.addEventListener("abort", abort, { once: true });
    timer = setTimeout(
      () =>
        controller.abort(
          new Error(
            "AI 等待超时，原文已保留。请在 AI 配置中测试模型；本地模型首次下载可能需要更长时间。",
          ),
        ),
      timeoutMs,
    );
    if (controller.signal.aborted) abort();
  });
  try {
    return await Promise.race([
      cancelled,
      Promise.resolve().then(() => {
        controller.signal.throwIfAborted();
        return work(controller.signal);
      }),
    ]);
  } finally {
    clearTimeout(timer);
    if (abort) controller.signal.removeEventListener("abort", abort);
  }
}
