import { isSearchField } from "./search-field";

// Classify metadata only. A user's draft never decides whether we attach UI.
export function isWritingField(value: EventTarget | null): value is HTMLElement {
  if (!(value instanceof HTMLElement) || !value.isConnected) return false;
  if (value.closest('[data-chaci-ignore],[inert],[aria-disabled="true"],[aria-readonly="true"]'))
    return false;
  const root = value.getRootNode();
  if (root instanceof ShadowRoot && root.host.closest("[data-chaci-ignore],[inert]")) return false;
  if (isSearchField(value)) return false;
  if (value instanceof HTMLInputElement || value instanceof HTMLTextAreaElement) {
    if (value.disabled || value.readOnly || value.matches(":disabled")) return false;
    if (value instanceof HTMLInputElement && value.type !== "text") return false;
    const autocomplete = value.autocomplete.toLowerCase().split(/\s+/).at(-1) ?? "";
    if (
      /^(?:username|.*password|one-time-code|email|tel.*|cc-.*|.*name|.*address.*|postal-code|bday.*|organization.*|country.*)$/.test(
        autocomplete,
      )
    )
      return false;
    const identity = `${value.id} ${value.getAttribute("name") ?? ""}`.replace(
      /([a-z])([A-Z])/g,
      "$1 $2",
    );
    if (
      /(?:^|[\s_-])(?:email|username|password|otp|verification|phone|address|postcode|zip)(?:$|[\s_-])/i.test(
        identity,
      )
    )
      return false;
  } else if (!value.isContentEditable) return false;
  // Hidden editors and inactive SPA composers must not leave floating controls.
  const rect = value.getBoundingClientRect();
  const style = getComputedStyle(value);
  return (
    rect.width > 0 && rect.height > 0 && style.visibility === "visible" && style.display !== "none"
  );
}
