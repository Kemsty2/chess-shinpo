import { describe, expect, it } from 'vitest';
import { routeMeta } from './routes';

describe('routeMeta', () => {
  it('maps every app route to a document title and announcement', () => {
    expect(routeMeta('')).toEqual({ title: 'Home · Chess Shinpo', announcement: 'Home page' });
    expect(routeMeta('/')).toEqual({ title: 'Home · Chess Shinpo', announcement: 'Home page' });
    expect(routeMeta('/games/')).toEqual({
      title: 'Games · Chess Shinpo',
      announcement: 'Games page',
    });
    expect(routeMeta('/games/abc')).toEqual({
      title: 'Game review · Chess Shinpo',
      announcement: 'Game review',
    });
    expect(routeMeta('/puzzles')).toEqual({
      title: 'Puzzles · Chess Shinpo',
      announcement: 'Puzzles page',
    });
    expect(routeMeta('/analysis')).toEqual({
      title: 'Live analysis · Chess Shinpo',
      announcement: 'Live analysis',
    });
    expect(routeMeta('/puzzles/play')).toEqual({
      title: 'Puzzle practice · Chess Shinpo',
      announcement: 'Puzzle practice',
    });
    expect(routeMeta('/lessons')).toEqual({
      title: 'Lessons · Chess Shinpo',
      announcement: 'Lessons page',
    });
    expect(routeMeta('/lessons/missed_capture')).toEqual({
      title: 'Lesson · Chess Shinpo',
      announcement: 'Lesson detail',
    });
    expect(routeMeta('/progress')).toEqual({
      title: 'Progress · Chess Shinpo',
      announcement: 'Progress page',
    });
    expect(routeMeta('/settings')).toEqual({
      title: 'Settings · Chess Shinpo',
      announcement: 'Settings page',
    });
    expect(routeMeta('/unknown/path')).toEqual({
      title: 'Page not found · Chess Shinpo',
      announcement: 'Page not found',
    });
  });
});
