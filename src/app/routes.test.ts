import { describe, expect, it } from 'vitest';
import { routeMeta } from './routes';

describe('routeMeta', () => {
  it('maps every app route to a document title and announcement', () => {
    expect(routeMeta('')).toEqual({ title: 'Home · Shinpo', announcement: 'Home page' });
    expect(routeMeta('/')).toEqual({ title: 'Home · Shinpo', announcement: 'Home page' });
    expect(routeMeta('/games/')).toEqual({
      title: 'Games · Shinpo',
      announcement: 'Games page',
    });
    expect(routeMeta('/games/abc')).toEqual({
      title: 'Game review · Shinpo',
      announcement: 'Game review',
    });
    expect(routeMeta('/puzzles')).toEqual({
      title: 'Puzzles · Shinpo',
      announcement: 'Puzzles page',
    });
    expect(routeMeta('/analysis')).toEqual({
      title: 'Live analysis · Shinpo',
      announcement: 'Live analysis',
    });
    expect(routeMeta('/puzzles/play')).toEqual({
      title: 'Puzzle practice · Shinpo',
      announcement: 'Puzzle practice',
    });
    expect(routeMeta('/lessons')).toEqual({
      title: 'Lessons · Shinpo',
      announcement: 'Lessons page',
    });
    expect(routeMeta('/lessons/missed_capture')).toEqual({
      title: 'Lesson · Shinpo',
      announcement: 'Lesson detail',
    });
    expect(routeMeta('/progress')).toEqual({
      title: 'Progress · Shinpo',
      announcement: 'Progress page',
    });
    expect(routeMeta('/settings')).toEqual({
      title: 'Settings · Shinpo',
      announcement: 'Settings page',
    });
    expect(routeMeta('/unknown/path')).toEqual({
      title: 'Page not found · Shinpo',
      announcement: 'Page not found',
    });
  });
});
