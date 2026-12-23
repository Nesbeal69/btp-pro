import { useLayoutEffect, useRef } from 'react';

const SETTLE_MS = 160;
const STILL = { x: 0, y: 0 };

// Quand `order` change ou qu'un élément est lâché, chaque enfant de `listRef` (data-widget) glisse de son ancienne
// place à la nouvelle : transform seul, rien si l'utilisateur réduit les mouvements.
// Renvoie `release(offsetOf)`, à appeler en fin de geste : offsetOf(id) = décalage affiché à cet instant ({ x, y }).
// offsetLeft/Top ignorent défilement et transform.
export function useSettle(listRef, order) {
  const released = useRef(null);
  const previous = useRef({ order: '', places: new Map() });
  useLayoutEffect(() => {
    const items = listRef.current ? [...listRef.current.children] : [];
    const places = new Map(items.map(item => [item.dataset.widget, { x: item.offsetLeft, y: item.offsetTop }]));
    const { order: oldOrder, places: oldPlaces } = previous.current;
    const offsetOf = released.current;
    previous.current = { order, places };
    released.current = null;
    if ((order === oldOrder && !offsetOf) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    items.forEach(item => {
      const id = item.dataset.widget;
      const old = oldPlaces.get(id);
      if (!old) return;
      const offset = offsetOf?.(id) || STILL;
      const x = old.x + offset.x - places.get(id).x;
      const y = old.y + offset.y - places.get(id).y;
      if (Math.abs(x) >= 1 || Math.abs(y) >= 1) {
        item.animate([{ transform: `translate(${x}px, ${y}px)` }, { transform: 'none' }], { duration: SETTLE_MS, easing: 'ease-out' });
      }
    });
  });
  return offsetOf => { released.current = offsetOf; };
}
