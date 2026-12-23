import { useEffect, useRef, useState } from 'react';

const SCROLL_STEP = 10; // pixels par image, près d'un bord

const scrollParent = element => {
  let node = element.parentElement;
  while (node && !/auto|scroll/.test(getComputedStyle(node).overflowY)) node = node.parentElement;
  return node || document.documentElement;
};

// Zones de défilement automatique. Page entière : plus larges, à cause de l'en-tête et de la barre d'action fixes.
const scrollEdges = scroller => {
  if (scroller === document.documentElement) {
    const zone = Math.min(120, window.innerHeight / 4);
    return { top: zone, bottom: window.innerHeight - zone };
  }
  const { top, bottom } = scroller.getBoundingClientRect();
  return { top: top + 48, bottom: bottom - 48 };
};

// Glisser-déposer par une poignée, à la souris ou au doigt (Pointer Events). La poignée doit être en
// touch-action: none ; le reste de l'écran défile normalement. Aucune donnée n'est modifiée pendant le geste.
// - containerRef : élément dont les enfants sont les éléments à déplacer, dans l'ordre ;
// - track(rects, from, { x, y, dx, dy }) : état du geste, dont `index`, la position visée ;
// - onEnd(drag, cancelled) : fin du geste. Échap ou une interruption du système l'annule.
export function useDragGesture({ containerRef, track, onEnd }) {
  const gesture = useRef(null);
  const [drag, setDrag] = useState(null); // { id, from, index, … }
  const dragging = Boolean(drag);

  const update = () => {
    const current = gesture.current;
    // Coordonnées du début du geste : un défilement compte comme un déplacement.
    const scrolled = current.scroller.scrollTop - current.startScroll;
    const point = { x: current.x, y: current.y + scrolled, dx: current.x - current.startX, dy: current.y + scrolled - current.startY };
    current.drag = { id: current.id, from: current.from, ...current.track(current.rects, current.from, point) };
    setDrag(current.drag);
  };

  const autoScroll = () => {
    const current = gesture.current;
    if (!current) return;
    current.frame = 0;
    const { top, bottom } = scrollEdges(current.scroller);
    const step = current.y < top ? -SCROLL_STEP : current.y > bottom ? SCROLL_STEP : 0;
    const before = current.scroller.scrollTop;
    if (step) current.scroller.scrollTop += step;
    if (current.scroller.scrollTop === before) return;
    update();
    current.frame = requestAnimationFrame(autoScroll);
  };

  const finish = (cancelled, end) => {
    const current = gesture.current;
    if (!current) return;
    cancelAnimationFrame(current.frame);
    gesture.current = null;
    setDrag(null);
    end(current.drag, cancelled);
  };

  useEffect(() => {
    if (!dragging) return undefined;
    // En capture : Échap annule le geste sans fermer le panneau qui le contient.
    const onKeyDown = event => {
      if (event.key !== 'Escape' || !gesture.current) return;
      event.preventDefault();
      event.stopPropagation();
      finish(true, gesture.current.onEnd);
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [dragging]);

  // Écran quitté pendant un geste : le défilement automatique s'arrête.
  useEffect(() => () => { gesture.current = null; }, []);

  const mine = event => gesture.current?.pointerId === event.pointerId;

  const handleProps = (id, from) => ({
    onPointerDown: event => {
      if (event.button !== 0 || gesture.current) return;
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
      const scroller = scrollParent(containerRef.current);
      gesture.current = {
        id, from, track, onEnd, scroller, frame: 0,
        rects: [...containerRef.current.children].map(item => item.getBoundingClientRect()),
        pointerId: event.pointerId,
        startX: event.clientX, startY: event.clientY, startScroll: scroller.scrollTop,
        x: event.clientX, y: event.clientY,
      };
      update();
    },
    onPointerMove: event => {
      if (!mine(event)) return;
      Object.assign(gesture.current, { x: event.clientX, y: event.clientY });
      update();
      if (!gesture.current.frame) autoScroll();
    },
    onPointerUp: event => { if (mine(event)) finish(false, onEnd); },
    onPointerCancel: event => { if (mine(event)) finish(true, onEnd); },
    onContextMenu: event => event.preventDefault(), // appui long au doigt
  });

  return { drag, handleProps };
}
