export type RichTextListType = "ul" | "ol";

const elementForNode = (node: Node | null) => node instanceof HTMLElement ? node : node?.parentElement;

const caretBoundaryNode = (range: Range) => {
  if (!range.collapsed || !(range.startContainer instanceof Element)) return null;
  const container = range.startContainer;
  const before = container.childNodes[range.startOffset - 1];
  const after = container.childNodes[range.startOffset];
  const useTrailingEdge = !!before;
  let candidate: ChildNode | null = before ?? after ?? null;
  while (candidate?.childNodes.length) candidate = useTrailingEdge ? candidate.lastChild : candidate.firstChild;
  return { node: candidate, useTrailingEdge };
};

/** Returns the inline-format context immediately beside a collapsed boundary. */
export const formatElementAtRange = (editor: HTMLElement, range: Range) => {
  const boundary = caretBoundaryNode(range);
  const node = boundary?.node ?? range.startContainer;
  const element = elementForNode(node);
  return element && editor.contains(element) ? element : editor;
};

/**
 * Editing engines can leave a visually trailing caret on the editor element,
 * where queryCommandState loses the inline styles of the text immediately to
 * its left. Move that equivalent caret into the text edge before toggling.
 */
export const inlineCaretRangeAtBoundary = (editor: HTMLElement, range: Range) => {
  const boundary = caretBoundaryNode(range);
  if (!(boundary?.node instanceof Text) || !editor.contains(boundary.node)) return range;
  const adjusted = document.createRange();
  adjusted.setStart(boundary.node, boundary.useTrailingEdge ? boundary.node.data.length : 0);
  adjusted.collapse(true);
  return adjusted;
};

export const listTypeAtRange = (editor: HTMLElement, range: Range): RichTextListType | null => {
  const element = elementForNode(range.startContainer);
  const list = element?.closest<HTMLUListElement | HTMLOListElement>("ul, ol");
  if (!list || !editor.contains(list)) return null;
  return list.tagName.toLowerCase() as RichTextListType;
};

const directEditorChild = (editor: HTMLElement, node: Node) => {
  let current: Node | null = node.nodeType === Node.ELEMENT_NODE ? node : node.parentNode;
  while (current?.parentNode && current.parentNode !== editor) current = current.parentNode;
  return current?.parentNode === editor ? current : null;
};

const replaceListType = (list: HTMLUListElement | HTMLOListElement, type: RichTextListType) => {
  const replacement = document.createElement(type);
  while (list.firstChild) replacement.appendChild(list.firstChild);
  list.replaceWith(replacement);
};

const unwrapList = (list: HTMLUListElement | HTMLOListElement) => {
  const fragment = document.createDocumentFragment();
  [...list.children].forEach((child) => {
    const block = document.createElement("div");
    while (child.firstChild) block.appendChild(child.firstChild);
    if (!block.firstChild) block.appendChild(document.createElement("br"));
    fragment.appendChild(block);
  });
  list.replaceWith(fragment);
};

/**
 * Browser editing engines normally implement list commands themselves. This
 * deterministic fallback covers engines that omit or reject execCommand while
 * retaining the same paragraph-level behavior.
 */
export const toggleListAtRange = (editor: HTMLElement, range: Range, type: RichTextListType) => {
  if (!editor.contains(range.startContainer) || !editor.contains(range.endContainer)) return null;
  const collapsed = range.collapsed;
  const startMarker = document.createElement("span");
  startMarker.dataset.richTextBoundary = "start";
  if (!collapsed) {
    const endMarker = document.createElement("span");
    endMarker.dataset.richTextBoundary = "end";
    const end = range.cloneRange();
    end.collapse(false);
    end.insertNode(endMarker);
  }
  const start = range.cloneRange();
  start.collapse(true);
  start.insertNode(startMarker);
  const startElement = startMarker;
  const existingList = startElement?.closest<HTMLUListElement | HTMLOListElement>("ul, ol");
  if (existingList && editor.contains(existingList)) {
    if (existingList.tagName.toLowerCase() === type) unwrapList(existingList);
    else replaceListType(existingList, type);
  } else {
    const markedRange = document.createRange();
    markedRange.setStartBefore(startMarker);
    const endMarker = editor.querySelector<HTMLElement>('[data-rich-text-boundary="end"]');
    if (endMarker) markedRange.setEndAfter(endMarker);
    else markedRange.collapse(true);
    const directChildren = [...editor.childNodes].filter((node) => {
      if (node.nodeType === Node.TEXT_NODE && !node.textContent?.trim()) return false;
      try { return markedRange.intersectsNode(node); }
      catch { return node === directEditorChild(editor, startMarker); }
    });
    const affected = directChildren.length ? directChildren : [directEditorChild(editor, startMarker)].filter((node): node is Node => !!node);
    if (!affected.length) {
      startMarker.remove();
      endMarker?.remove();
      return null;
    }

    const list = document.createElement(type);
    affected[0].parentNode?.insertBefore(list, affected[0]);
    affected.forEach((node) => {
      const item = document.createElement("li");
      if (node === startMarker) {
        // An otherwise empty editor has no paragraph wrapper, so the boundary
        // marker itself is the only affected child. Keep it inside the new
        // item until the restored caret range has been created.
        item.appendChild(startMarker);
      } else if (node.nodeType === Node.ELEMENT_NODE) {
        while (node.firstChild) item.appendChild(node.firstChild);
        node.parentNode?.removeChild(node);
      } else item.appendChild(node);
      if (![...item.childNodes].some((child) => child !== startMarker)) item.appendChild(document.createElement("br"));
      list.appendChild(item);
    });
  }

  const endMarker = editor.querySelector<HTMLElement>('[data-rich-text-boundary="end"]');
  const nextRange = document.createRange();
  nextRange.setStartAfter(startMarker);
  if (endMarker) nextRange.setEndBefore(endMarker);
  else nextRange.collapse(true);
  startMarker.remove();
  endMarker?.remove();
  return nextRange;
};

const listItemIsEmpty = (item: HTMLLIElement) => {
  const clone = item.cloneNode(true) as HTMLLIElement;
  clone.querySelectorAll("br").forEach((node) => node.remove());
  return !clone.textContent?.trim() && !clone.querySelector("img, video, audio, iframe");
};

const listItemCaretAtRange = (editor: HTMLElement, range: Range) => {
  const directItem = elementForNode(range.startContainer)?.closest<HTMLLIElement>("li");
  if (directItem && editor.contains(directItem)) return { item: directItem, caret: range.cloneRange() };
  if (!range.collapsed || !(range.startContainer instanceof HTMLElement) || !range.startContainer.matches("ul, ol")) return null;
  const list = range.startContainer;
  if (!editor.contains(list)) return null;
  const before = list.childNodes[range.startOffset - 1];
  const after = list.childNodes[range.startOffset];
  const item = before instanceof HTMLLIElement ? before : after instanceof HTMLLIElement ? after : null;
  if (!item) return null;
  const caret = document.createRange();
  caret.selectNodeContents(item);
  caret.collapse(before === item ? false : true);
  return { item, caret };
};

/** Handles Enter inside authored lists without depending on browser-specific editing DOM. */
export const enterInListAtRange = (editor: HTMLElement, range: Range) => {
  if (!editor.contains(range.startContainer) || !editor.contains(range.endContainer)) return null;
  const context = listItemCaretAtRange(editor, range);
  const item = context?.item;
  const list = item?.parentElement?.matches("ul, ol") ? item.parentElement as HTMLUListElement | HTMLOListElement : null;
  if (!item || !list || !editor.contains(list)) return null;

  const caret = context.caret;
  if (!caret.collapsed) {
    caret.deleteContents();
    caret.collapse(true);
  }

  if (listItemIsEmpty(item)) {
    const block = document.createElement("div");
    block.appendChild(document.createElement("br"));
    const followingItems: HTMLLIElement[] = [];
    for (let sibling = item.nextElementSibling; sibling; sibling = sibling.nextElementSibling) {
      if (sibling instanceof HTMLLIElement) followingItems.push(sibling);
    }
    const trailingList = followingItems.length ? document.createElement(list.tagName.toLowerCase()) : null;
    followingItems.forEach((sibling) => trailingList?.appendChild(sibling));
    list.parentNode?.insertBefore(block, list.nextSibling);
    if (trailingList) block.parentNode?.insertBefore(trailingList, block.nextSibling);
    item.remove();
    if (!list.children.length) list.remove();
    const nextRange = document.createRange();
    nextRange.setStart(block, 0);
    nextRange.collapse(true);
    return nextRange;
  }

  const tail = document.createRange();
  tail.setStart(caret.startContainer, caret.startOffset);
  tail.setEnd(item, item.childNodes.length);
  const fragment = tail.extractContents();
  const nextItem = document.createElement("li");
  nextItem.appendChild(fragment);
  if (!nextItem.firstChild) nextItem.appendChild(document.createElement("br"));
  list.insertBefore(nextItem, item.nextSibling);
  const nextRange = document.createRange();
  nextRange.setStart(nextItem, 0);
  nextRange.collapse(true);
  return nextRange;
};

export type RichTextListIndentDirection = "indent" | "outdent";

const directChildList = (item: HTMLLIElement, type: RichTextListType) => [...item.children]
  .find((child): child is HTMLUListElement | HTMLOListElement => child.tagName.toLowerCase() === type);

/** Changes the nesting level of the list item containing a collapsed caret. */
export const changeListIndentAtRange = (editor: HTMLElement, range: Range, direction: RichTextListIndentDirection) => {
  if (!range.collapsed || !editor.contains(range.startContainer) || !editor.contains(range.endContainer)) return null;
  const context = listItemCaretAtRange(editor, range);
  const item = context?.item;
  const list = item?.parentElement?.matches("ul, ol") ? item.parentElement as HTMLUListElement | HTMLOListElement : null;
  if (!item || !list || !editor.contains(list)) return null;
  const type = list.tagName.toLowerCase() as RichTextListType;
  const marker = document.createElement("span");
  marker.dataset.richTextBoundary = "caret";

  if (direction === "indent") {
    const previousItem = item.previousElementSibling;
    if (!(previousItem instanceof HTMLLIElement)) return null;
    context.caret.insertNode(marker);
    const nestedList = directChildList(previousItem, type) ?? document.createElement(type);
    if (!nestedList.parentElement) previousItem.appendChild(nestedList);
    nestedList.appendChild(item);
  } else {
    const parentItem = list.parentElement;
    const outerList = parentItem?.parentElement?.matches("ul, ol")
      ? parentItem.parentElement as HTMLUListElement | HTMLOListElement
      : null;
    if (!(parentItem instanceof HTMLLIElement) || !outerList || !editor.contains(outerList)) return null;
    context.caret.insertNode(marker);
    // Following nested siblings must remain after the outdented item in visual
    // order, so make them children of that item before lifting it one level.
    const followingItems: HTMLLIElement[] = [];
    for (let sibling = item.nextElementSibling; sibling; sibling = sibling.nextElementSibling) {
      if (sibling instanceof HTMLLIElement) followingItems.push(sibling);
    }
    if (followingItems.length) {
      const trailingList = directChildList(item, type) ?? document.createElement(type);
      if (!trailingList.parentElement) item.appendChild(trailingList);
      followingItems.forEach((sibling) => trailingList.appendChild(sibling));
    }
    outerList.insertBefore(item, parentItem.nextSibling);
    if (!list.children.length) list.remove();
  }

  const markerParent = marker.parentNode;
  if (!markerParent) return null;
  let markerOffset = 0;
  for (let sibling = marker.previousSibling; sibling; sibling = sibling.previousSibling) markerOffset += 1;
  marker.remove();
  const nextRange = document.createRange();
  nextRange.setStart(markerParent, markerOffset);
  nextRange.collapse(true);
  return nextRange;
};
