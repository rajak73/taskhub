import { describe, expect, it } from "vitest";
import { formatClock, isSolved, memoryDeck, movableTiles, shuffledBoard, slide, solvedBoard, tileForArrow } from "./puzzles";

/** Standard solvability check for sliding puzzles. */
function solvable(board: number[], size: number) {
  const tiles = board.filter((v) => v !== 0);
  let inversions = 0;
  for (let i = 0; i < tiles.length; i++) for (let j = i + 1; j < tiles.length; j++) if (tiles[i] > tiles[j]) inversions++;
  if (size % 2 === 1) return inversions % 2 === 0;
  const emptyRowFromBottom = size - Math.floor(board.indexOf(0) / size);
  return (inversions + emptyRowFromBottom) % 2 === 1;
}

describe("sliding puzzle", () => {
  it("solved board is solved", () => {
    expect(solvedBoard(3)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 0]);
    expect(isSolved(solvedBoard(4))).toBe(true);
  });

  it("only tiles next to the gap move", () => {
    const b = solvedBoard(3); // gap at index 8
    expect(movableTiles(b, 3).sort()).toEqual([5, 7]);
    expect(slide(b, 3, 0)).toBe(b);
    expect(slide(b, 3, 7)).toEqual([1, 2, 3, 4, 5, 6, 7, 0, 8]);
  });

  it("shuffles to unsolved, solvable boards", () => {
    for (const size of [3, 4]) {
      for (let i = 0; i < 20; i++) {
        const b = shuffledBoard(size);
        expect(isSolved(b)).toBe(false);
        expect(solvable(b, size)).toBe(true);
        expect([...b].sort((x, y) => x - y)).toEqual([...solvedBoard(size)].sort((x, y) => x - y));
      }
    }
  });

  it("arrow keys move the tile opposite the gap", () => {
    const b = solvedBoard(3);
    expect(tileForArrow(b, 3, "ArrowDown")).toBe(5);
    expect(tileForArrow(b, 3, "ArrowRight")).toBe(7);
    expect(tileForArrow(b, 3, "ArrowUp")).toBeNull();
  });
});

describe("memory deck and clock", () => {
  it("has every symbol exactly twice", () => {
    const deck = memoryDeck(["a", "b", "c"]);
    expect(deck).toHaveLength(6);
    for (const s of ["a", "b", "c"]) expect(deck.filter((d) => d === s)).toHaveLength(2);
  });
  it("formats m:ss", () => {
    expect(formatClock(65)).toBe("1:05");
  });
});
