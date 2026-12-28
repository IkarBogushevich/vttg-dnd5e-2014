import type { Component, InjectionKey } from 'vue';
import { inject } from 'vue';

// Only descendants of the GM's review panel use an inline window.
// Item, spell, feature and class bodies keep their actual templates and styles.
export const cardReviewFrame: InjectionKey<Component> = Symbol('card-review');

export function useCardReviewFrame(defaultWindow?: Component) {
  const frame = inject(cardReviewFrame, null);
  return {
    DetailWindow: frame ?? defaultWindow,
    reviewTabs: frame ? { unmountOnHide: false } : {},
  };
}
