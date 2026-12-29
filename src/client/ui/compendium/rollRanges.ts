import type { ObjectDirective } from 'vue';

// Renderer builds tables inside tabs, sometimes after their parent is mounted.
// Keep only short die ranges on one line. Prose and long labels must still wrap.
const watchers = new WeakMap<HTMLElement, MutationObserver>();
const range = /^\d{1,3}\s*[–—-]\s*\d{1,3}$/u;
function format(root: HTMLElement) {
  for (const cell of root.querySelectorAll<HTMLElement>('tbody td')) {
    if (range.test(cell.textContent?.trim() ?? '')) {
      if (cell.style.whiteSpace !== 'nowrap') {
        cell.dataset.rollPreviousWrap = cell.style.whiteSpace;
        cell.style.whiteSpace = 'nowrap';
      }
    } else if (cell.dataset.rollPreviousWrap !== undefined) {
      cell.style.whiteSpace = cell.dataset.rollPreviousWrap;
      delete cell.dataset.rollPreviousWrap;
    }
  }
}
export const vRollRanges: ObjectDirective<HTMLElement> = {
  mounted(el) {
    format(el);
    const watcher = new MutationObserver(() => format(el));
    watcher.observe(el, { subtree: true, childList: true, characterData: true });
    watchers.set(el, watcher);
  },
  beforeUnmount(el) {
    watchers.get(el)?.disconnect();
    watchers.delete(el);
  },
};
