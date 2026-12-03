import { useRef } from "react";

// Positions are stored as fractions of the canvas. Keep each vertex and its selection ring visible.
export function boundedPosition(x, y, { width, height }, padding = 23) {
  const padX = Math.min(0.5, padding / width);
  const padY = Math.min(0.5, padding / height);
  return [Math.max(padX, Math.min(1 - padX, x)), Math.max(padY, Math.min(1 - padY, y))];
}

export default function useGraphGestures(editor, nodes, size, viewport, expanded, padding) {
  const gesture = useRef(null);
  if (!editor && !expanded) return {};

  function start(event) {
    if (gesture.current || event.button !== 0 || event.isPrimary === false) return;
    const svg = event.currentTarget;
    const { left, top, width, height } = svg.getBoundingClientRect();
    if (!width || !height) return;
    const id = editor && event.target.closest("[data-vertex]")?.dataset.vertex;
    const node = nodes.find(item => item.id === id);
    gesture.current = {
      pointer: event.pointerId, id, edge: event.target.closest("[data-edge]")?.dataset.edge,
      startX: event.clientX, startY: event.clientY, moved: false,
      scrollLeft: viewport.current.scrollLeft, scrollTop: viewport.current.scrollTop,
      offsetX: node ? node.x / size.width - (event.clientX - left) / width : 0,
      offsetY: node ? node.y / size.height - (event.clientY - top) / height : 0,
    };
    svg.setPointerCapture?.(event.pointerId);
  }

  function track(event, finish) {
    const press = gesture.current;
    if (!press || press.pointer !== event.pointerId) return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (finish) gesture.current = null;
    if (!rect.width || !rect.height) return;
    if (Math.hypot(event.clientX - press.startX, event.clientY - press.startY) >= 6) press.moved = true;
    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;
    if (press.moved) {
      if (press.id) editor.move(press.id, boundedPosition(x + press.offsetX, y + press.offsetY, rect, padding));
      else if (expanded) {
        viewport.current.scrollTo({
          left: press.scrollLeft + press.startX - event.clientX,
          top: press.scrollTop + press.startY - event.clientY,
          behavior: "instant",
        });
      }
    } else if (finish && editor) {
      if (press.id) editor.select(press.id);
      else if (press.edge) editor.openEdge(...press.edge.split("-"));
      else if (x >= 0 && x <= 1 && y >= 0 && y <= 1) editor.add(boundedPosition(x, y, rect, padding));
    }
  }

  function cancel(event) {
    if (gesture.current?.pointer === event.pointerId) gesture.current = null;
  }

  function keyDown(event) {
    if (!editor) return;
    const id = event.target.closest("[data-vertex]")?.dataset.vertex;
    if (event.key === "Escape") editor.select(null);
    if (!id) return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (!event.repeat) editor.select(id);
      return;
    }
    const delta = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] }[event.key];
    if (delta) {
      event.preventDefault();
      const node = nodes.find(item => item.id === id);
      editor.move(id, boundedPosition((node.x + delta[0]) / size.width, (node.y + delta[1]) / size.height, size, padding));
    }
  }

  return {
    onPointerDown: start, onPointerMove: event => track(event, false), onPointerUp: event => track(event, true),
    onPointerCancel: cancel, onLostPointerCapture: event => { if (event.target === event.currentTarget) cancel(event); }, onKeyDown: keyDown,
    onClick: event => {
      // Assistive technology can activate a vertex without generating pointer events.
      const id = event.target.closest("[data-vertex]")?.dataset.vertex;
      if (editor && event.detail === 0 && id) editor.select(id);
    },
  };
}
