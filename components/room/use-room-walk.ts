import { useCallback, useEffect, useRef, useState } from "react";

export type RoomStation = "pc" | "closet";
type Direction = -1 | 1;

const stationPositions = { pc: 23, closet: 76 };
const startingPosition = 45;
const keyboardDirections: Readonly<Record<string, Direction | undefined>> = { ArrowLeft: -1, ArrowRight: 1 };

function stationAt(x: number): RoomStation | null {
  if (x <= 30) return "pc";
  if (x >= 69) return "closet";
  return null;
}

export function useRoomWalk(blocked: boolean, openStation: (station: RoomStation) => void) {
  const xRef = useRef(startingPosition);
  const [x, setX] = useState(startingPosition);

  const setPosition = useCallback((next: number) => {
    const bounded = Math.max(13, Math.min(86, next));
    if (bounded === xRef.current) return;
    xRef.current = bounded;
    setX(bounded);
  }, []);
  const nudge = useCallback((direction: Direction) => setPosition(xRef.current + 5 * direction), [setPosition]);
  const interact = useCallback(() => {
    const station = stationAt(xRef.current);
    if (station && !blocked) openStation(station);
  }, [blocked, openStation]);

  useEffect(() => {
    if (blocked) return;
    let direction: Direction | undefined;
    let frame = 0;
    let last = 0;
    function stop() {
      direction = undefined;
      last = 0;
      window.cancelAnimationFrame(frame);
    }
    function walk(now: number) {
      if (!direction) return;
      if (last) setPosition(xRef.current + direction * Math.min(50, now - last) * .041);
      last = now;
      frame = window.requestAnimationFrame(walk);
    }
    function keydown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
        (event.target instanceof Element && event.target.closest("input, textarea, select, [contenteditable=true]")) ||
        document.querySelector("dialog[open]")) return;

      const nextDirection = keyboardDirections[event.key];
      if (nextDirection) {
        event.preventDefault();
        if (event.repeat) return;
        stop();
        nudge(nextDirection);
        direction = nextDirection;
        frame = window.requestAnimationFrame(walk);
      } else if (event.key.toLowerCase() === "e" && !event.repeat && stationAt(xRef.current)) {
        event.preventDefault();
        stop();
        interact();
      }
    }
    function keyup(event: KeyboardEvent) {
      if (keyboardDirections[event.key] === direction) stop();
    }
    window.addEventListener("keydown", keydown);
    window.addEventListener("keyup", keyup);
    window.addEventListener("blur", stop);
    return () => {
      stop();
      window.removeEventListener("keydown", keydown);
      window.removeEventListener("keyup", keyup);
      window.removeEventListener("blur", stop);
    };
  }, [blocked, interact, nudge, setPosition]);

  return {
    x,
    near: stationAt(x),
    nudge,
    interact,
    enter: (station: RoomStation) => {
      setPosition(stationPositions[station]);
      openStation(station);
    },
  };
}
