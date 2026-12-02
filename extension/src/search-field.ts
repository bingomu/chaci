// Search controls are not writing surfaces, even when implemented as textareas
// or contenteditable elements. Inspect field metadata, never the user's draft.
export function isSearchField(element: HTMLElement): boolean {
  if (element.closest('input[type="search" i],[role="searchbox" i],[role="search" i],search'))
    return true;
  if (element.getAttribute("enterkeyhint")?.toLowerCase() === "search") return true;

  const identifier = [element.id, element.getAttribute("name") ?? ""]
    .join(" ")
    .replace(/([a-z])([A-Z])/g, "$1 $2");
  // DeepSeek's message textarea is named "search". Exempt only this known
  // composer from the weak identifier heuristic; explicit search semantics and
  // search labels above/below still take precedence, including on DeepSeek.
  const deepSeekComposer =
    element instanceof HTMLTextAreaElement &&
    element.ownerDocument.location.hostname === "chat.deepseek.com" &&
    /^(?:给\s*DeepSeek\s*发送消息|Message\s+DeepSeek|Send a message to\s+DeepSeek)\s*$/i.test(
      element.getAttribute("placeholder")?.trim() ?? "",
    );
  if (
    !deepSeekComposer &&
    /(?:^|[\s_\-:])(?:search|filter|find)(?:(?:box|input|field|query|term|text))?(?:$|[\s_\-:])/i.test(
      identifier,
    )
  )
    return true;
  if (element instanceof HTMLInputElement && /^(?:q|s|query|keywords?)$/i.test(element.name))
    return true;

  const root = element.getRootNode() as Document | ShadowRoot;
  const labelledBy = (element.getAttribute("aria-labelledby") ?? "")
    .split(/\s+/)
    .map((id) => root.getElementById(id)?.textContent ?? "");
  const labels =
    element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement
      ? Array.from(element.labels ?? [], (label) => label.textContent ?? "")
      : [];
  const descriptions = [
    element.getAttribute("placeholder"),
    element.getAttribute("aria-label"),
    element.getAttribute("title"),
    element.getAttribute("data-placeholder"),
    ...labelledBy,
    ...labels,
  ];
  if (
    descriptions.some(
      (text) =>
        text &&
        /^(?:[\s🔍🔎⌕]*(?:(?:please\s+)?(?:type\s+to\s+|enter\s+(?:a\s+)?|quick\s+|global\s+)|(?:请|請)(?:输入|輸入)?|点击|點擊)?)(?:search\b|find\b|filter\b|搜索|搜尋|查找|查詢|查询|检索|檢索|筛选|篩選)/iu.test(
          text.trim(),
        ),
    )
  )
    return true;

  // A shadow-root searchbox may expose its search semantics on the host.
  return root instanceof ShadowRoot && isSearchField(root.host as HTMLElement);
}
