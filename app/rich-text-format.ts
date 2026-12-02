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
  // A row's nested lists are separate authored rows and do not make the
  // containing row itself nonempty.
  clone.querySelectorAll("ul, ol").forEach((node) => node.remove());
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
    return changeListIndentAtRange(editor, caret, "outdent");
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

const listItemFromBoundary = (editor: HTMLElement, node: Node) => {
  const item = elementForNode(node)?.closest<HTMLLIElement>("li");
  return item && editor.contains(item) ? item : null;
};

const listItemsInRange = (editor: HTMLElement, range: Range) => {
  const start = listItemFromBoundary(editor, range.startContainer);
  let end = listItemFromBoundary(editor, range.endContainer);
  if (!start) return null;
  const list = start.parentElement;
  if (!(list instanceof HTMLElement) || !list.matches("ul, ol") || !editor.contains(list)) return null;
  if (!end) {
    // A browser may extend a row selection to the exact beginning of the
    // following paragraph. Treat that endpoint as exclusive and keep the
    // paragraph outside the structural list operation.
    const listBlock = directEditorChild(editor, list);
    const endBlock = directEditorChild(editor, range.endContainer);
    const firstText = endBlock ? document.createTreeWalker(endBlock, NodeFilter.SHOW_TEXT).nextNode() : null;
    const atFollowingBlockStart = !!endBlock && endBlock === listBlock?.nextSibling
      && ((range.endContainer === endBlock && range.endOffset === 0) || (range.endContainer === firstText && range.endOffset === 0));
    const lastChild = list.lastElementChild;
    if (atFollowingBlockStart && lastChild instanceof HTMLLIElement) end = lastChild;
  }
  if (!end || start.parentElement !== end.parentElement) return null;
  const items = [...list.children].filter((child): child is HTMLLIElement => child instanceof HTMLLIElement);
  const first = items.indexOf(start);
  let last = items.indexOf(end);
  if (!range.collapsed && end !== start && last > first) {
    const firstText = document.createTreeWalker(end, NodeFilter.SHOW_TEXT).nextNode();
    if ((range.endContainer === end && range.endOffset === 0) || (range.endContainer === firstText && range.endOffset === 0)) last -= 1;
  }
  if (first < 0 || last < first) return null;
  return { list: list as HTMLUListElement | HTMLOListElement, items: items.slice(first, last + 1), allItems: items };
};

const cloneListShell = (list: HTMLUListElement | HTMLOListElement, items: HTMLLIElement[], startIndex: number) => {
  const clone = list.cloneNode(false) as HTMLUListElement | HTMLOListElement;
  if (list instanceof HTMLOListElement) {
    let ordinal = list.hasAttribute("start") ? list.start : list.reversed ? items.length : 1;
    const step = list.reversed ? -1 : 1;
    for (let index = 0; index <= startIndex && index < items.length; index += 1) {
      if (index > 0) ordinal += step;
      if (items[index].hasAttribute("value")) ordinal = items[index].value;
    }
    // An explicit start keeps trailing rows numbered as they were in the
    // original list, including reversed lists and per-item value overrides.
    clone.setAttribute("start", String(ordinal));
  }
  return clone;
};

const createNestedListShell = (list: HTMLUListElement | HTMLOListElement) => {
  const nested = list.cloneNode(false) as HTMLUListElement | HTMLOListElement;
  // Root numbering does not carry into a new nested sequence. Retain reversed
  // and presentation attributes, while allowing the nested list to calculate
  // its own default first ordinal.
  nested.removeAttribute("start");
  return nested;
};

const addRangeMarkers = (range: Range) => {
  const start = document.createElement("span");
  start.dataset.richTextBoundary = "start";
  const end = range.collapsed ? null : document.createElement("span");
  if (end) end.dataset.richTextBoundary = "end";
  if (end) {
    const endRange = range.cloneRange();
    endRange.collapse(false);
    endRange.insertNode(end);
  }
  const startRange = range.cloneRange();
  startRange.collapse(true);
  startRange.insertNode(start);
  return { start, end };
};

const rangeFromMarkers = (start: HTMLElement, end: HTMLElement | null) => {
  const removeMarker = (marker: HTMLElement) => {
    const parent = marker.parentNode!;
    const previous = marker.previousSibling;
    const next = marker.nextSibling;
    let node: Node = parent;
    const markerNode = marker as unknown as Node;
    let offset = 0;
    for (let child = parent.firstChild; child && child !== markerNode; child = child.nextSibling) offset += 1;
    if (previous instanceof Text && next instanceof Text) {
      offset = previous.data.length;
      previous.appendData(next.data);
      next.remove();
      node = previous;
    } else if (previous instanceof Text) {
      node = previous;
      offset = previous.data.length;
    } else if (next instanceof Text) {
      node = next;
      offset = 0;
    }
    marker.remove();
    return { node, offset };
  };
  const startBoundary = removeMarker(start);
  const endBoundary = end ? removeMarker(end) : startBoundary;
  const restored = document.createRange();
  restored.setStart(startBoundary.node, startBoundary.offset);
  restored.setEnd(endBoundary.node, endBoundary.offset);
  return restored;
};

/**
 * Changes list nesting without depending on browser-specific Tab behavior.
 * A boundary inside a valid list is consumed as a no-op (and returns its
 * range); ranges outside a list return null so callers can retain normal Tab.
 */
export const changeListIndentAtRange = (editor: HTMLElement, range: Range, direction: "indent" | "outdent"): Range | null => {
  if (!editor.contains(range.startContainer) || !editor.contains(range.endContainer)) return null;
  const context = range.collapsed ? listItemCaretAtRange(editor, range) : null;
  const selected = listItemsInRange(editor, range);
  const list = selected?.list ?? context?.item.parentElement;
  if (!(list instanceof HTMLElement) || !list.matches("ul, ol") || !editor.contains(list)) return null;
  const items = selected?.items ?? (context ? [context.item] : []);
  if (!items.length) return null;
  const first = items[0];
  const last = items[items.length - 1];
  const operationRange = context?.caret ?? range;
  const markers = addRangeMarkers(operationRange);

  if (direction === "indent") {
    const previous = first.previousElementSibling;
    if (!(previous instanceof HTMLLIElement)) {
      // At the start of a list, represent the extra level with a valid LI
      // containing only a nested list. Styling can suppress its bullet without
      // introducing a visible blank text row or invalid list structure.
      const placeholder = document.createElement("li");
      placeholder.className = "list-indent-placeholder";
      const childList = createNestedListShell(list as unknown as HTMLUListElement | HTMLOListElement);
      list.insertBefore(placeholder, first);
      placeholder.appendChild(childList);
      items.forEach((item) => childList.appendChild(item));
      return rangeFromMarkers(markers.start, markers.end);
    }
    let childList = [...previous.children].find((child): child is HTMLUListElement | HTMLOListElement => child instanceof HTMLElement && child.matches(list.tagName.toLowerCase())) ?? null;
    if (!childList) {
      childList = createNestedListShell(list as unknown as HTMLUListElement | HTMLOListElement);
      previous.appendChild(childList);
    }
    items.forEach((item) => childList!.appendChild(item));
    if (!list.children.length) list.remove();
    return rangeFromMarkers(markers.start, markers.end);
  }

  const parentItem = list.parentElement?.matches("li") ? list.parentElement as HTMLLIElement : null;
  const parentList = parentItem?.parentElement?.matches("ul, ol") ? parentItem.parentElement as HTMLUListElement | HTMLOListElement : null;
  if (parentItem && parentList) {
    const allItems = [...list.children].filter((child): child is HTMLLIElement => child instanceof HTMLLIElement);
    const lastIndex = allItems.indexOf(last);
    const trailing = lastIndex >= 0 ? allItems.slice(lastIndex + 1) : [];
    let insertionPoint: Node = parentItem;
    items.forEach((item) => {
      insertionPoint.parentNode!.insertBefore(item, insertionPoint.nextSibling);
      insertionPoint = item;
    });
    if (trailing.length) {
      const childList = [...last.children].find((child): child is HTMLUListElement | HTMLOListElement => child instanceof HTMLElement && child.matches(list.tagName.toLowerCase()))
        ?? cloneListShell(list as HTMLUListElement | HTMLOListElement, allItems, lastIndex + 1);
      if (!childList.parentNode) last.appendChild(childList);
      trailing.forEach((item) => childList.appendChild(item));
    }
    if (!list.children.length) {
      list.remove();
      if (parentItem.classList.contains("list-indent-placeholder") && !parentItem.children.length && !parentItem.textContent?.trim()) parentItem.remove();
    }
    return rangeFromMarkers(markers.start, markers.end);
  }

  // Shift+Tab at the top level removes list formatting, splitting around the
  // selected rows so unselected siblings keep their order and list metadata.
  const allItems = selected?.allItems ?? [...list.children].filter((child): child is HTMLLIElement => child instanceof HTMLLIElement);
  const firstIndex = allItems.indexOf(first);
  const lastIndex = allItems.indexOf(last);
  if (firstIndex < 0 || lastIndex < firstIndex) return rangeFromMarkers(markers.start, markers.end);
  const prefix = allItems.slice(0, firstIndex);
  const trailing = allItems.slice(lastIndex + 1);
  const afterList = list.nextSibling;
  const trailingList = trailing.length ? cloneListShell(list as HTMLUListElement | HTMLOListElement, allItems, lastIndex + 1) : null;
  trailing.forEach((item) => trailingList!.appendChild(item));
  const blocks = items.map((item) => {
    const block = document.createElement("div");
    while (item.firstChild) block.appendChild(item.firstChild);
    if (!block.firstChild) block.appendChild(document.createElement("br"));
    item.remove();
    return block;
  });
  const insertionParent = list.parentNode;
  let insertionPoint: Node | null = prefix.length ? list : null;
  if (!prefix.length) {
    list.remove();
    if (trailingList) insertionParent?.insertBefore(trailingList, afterList);
    blocks.forEach((block) => insertionParent?.insertBefore(block, trailingList ?? afterList));
  } else {
    blocks.forEach((block) => { insertionParent?.insertBefore(block, insertionPoint!.nextSibling); insertionPoint = block; });
    if (trailingList) insertionParent?.insertBefore(trailingList, insertionPoint!.nextSibling);
  }
  return rangeFromMarkers(markers.start, markers.end);
};
