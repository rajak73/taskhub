/**
 * Pure logic for the break-zone puzzles. No React — unit-tested.
 * Sliding board: array of tile numbers, 0 = the empty slot, solved = 1..n-1 then 0.
 */

export function solvedBoard(size: number): number[] {
  return [...Array.from({ length: size * size - 1 }, (_, i) => i + 1), 0];
}

export function isSolved(board: number[]): boolean {
  return board.every((v, i) => v === (i === board.length - 1 ? 0 : i + 1));
}

/** Indexes of tiles that can slide into the empty slot. */
export function movableTiles(board: number[], size: number): number[] {
  const e = board.indexOf(0);
  const r = Math.floor(e / size);
  const c = e % size;
  const out: number[] = [];
  if (r > 0) out.push(e - size);
  if (r < size - 1) out.push(e + size);
  if (c > 0) out.push(e - 1);
  if (c < size - 1) out.push(e + 1);
  return out;
}

/** Slides the tile at `index` into the empty slot; returns the same board if it can't move. */
export function slide(board: number[], size: number, index: number): number[] {
  if (!movableTiles(board, size).includes(index)) return board;
  const next = [...board];
  const e = next.indexOf(0);
  [next[e], next[index]] = [next[index], next[e]];
  return next;
}

/** Shuffles by making random legal moves from solved, so every board is solvable. */
export function shuffledBoard(size: number, moves = size * size * 25, random = Math.random): number[] {
  let board = solvedBoard(size);
  let prevEmpty = -1;
  for (let i = 0; i < moves; i++) {
    const options = movableTiles(board, size).filter((t) => t !== prevEmpty); // don't undo the last move
    const pick = options[Math.floor(random() * options.length)];
    prevEmpty = board.indexOf(0);
    board = slide(board, size, pick);
  }
  return isSolved(board) ? shuffledBoard(size, moves, random) : board;
}

/** Tile that moves when pressing an arrow key (the tile on the opposite side of the gap). */
export function tileForArrow(board: number[], size: number, key: "ArrowUp" | "ArrowDown" | "ArrowLeft" | "ArrowRight"): number | null {
  const e = board.indexOf(0);
  const r = Math.floor(e / size);
  const c = e % size;
  switch (key) {
    case "ArrowUp":
      return r < size - 1 ? e + size : null;
    case "ArrowDown":
      return r > 0 ? e - size : null;
    case "ArrowLeft":
      return c < size - 1 ? e + 1 : null;
    case "ArrowRight":
      return c > 0 ? e - 1 : null;
  }
}

/** Memory match: each symbol twice, shuffled (Fisher–Yates). */
export function memoryDeck<T>(symbols: T[], random = Math.random): T[] {
  const deck = [...symbols, ...symbols];
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

export function formatClock(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
