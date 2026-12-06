import { describe, expect, it } from 'vitest';
import { newSnake, placeFood, SNAKE_H, SNAKE_W, steer, stepSnake, type SnakeGame } from './snake';

const zero = () => 0;

describe('calculator snake', () => {
  it('moves one cell per step', () => {
    const g = stepSnake(newSnake(zero), zero);
    expect(g.body).toEqual([
      [6, 4],
      [5, 4],
      [4, 4],
    ]);
    expect(g.over).toBe(false);
  });

  it('turns on the next step, but never straight back', () => {
    const g = newSnake(zero);
    expect(steer(g, 'left')).toBe(g);
    const up = stepSnake(steer(g, 'up'), zero);
    expect(up.body[0]).toEqual([5, 3]);
    expect(up.dir).toBe('up');
  });

  it('grows and scores when it eats', () => {
    const g: SnakeGame = { ...newSnake(zero), food: [6, 4] };
    const fed = stepSnake(g, zero);
    expect(fed.score).toBe(1);
    expect(fed.body).toHaveLength(4);
    expect(fed.body.some((c) => c[0] === fed.food[0] && c[1] === fed.food[1])).toBe(false);
  });

  it('crashes into the wall', () => {
    let g: SnakeGame = { ...newSnake(zero), food: [0, 0] };
    for (let i = 0; i < SNAKE_W; i++) g = stepSnake(g, zero);
    expect(g.over).toBe(true);
    // A finished game stays finished.
    expect(stepSnake(g, zero)).toBe(g);
  });

  it('crashes into itself', () => {
    const g: SnakeGame = {
      ...newSnake(zero),
      body: [
        [5, 5],
        [5, 4],
        [6, 4],
        [6, 5],
        [6, 6],
      ],
      dir: 'down',
      next: 'right',
      food: [0, 0],
    };
    expect(stepSnake(g, zero).over).toBe(true);
  });

  it('puts food only on free cells', () => {
    const body = Array.from({ length: SNAKE_W * SNAKE_H - 1 }, (_, i) => [i % SNAKE_W, Math.floor(i / SNAKE_W)] as [number, number]);
    expect(placeFood(body, () => 0.99)).toEqual([SNAKE_W - 1, SNAKE_H - 1]);
    expect(placeFood([...body, [SNAKE_W - 1, SNAKE_H - 1]], zero)).toBeNull();
  });
});
