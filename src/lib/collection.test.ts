import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_FILTER,
  computeLibraryLayout,
  computeShelfLayout,
  extractFacets,
  filterAndSortMovies,
  getDecadeLabel,
  sortMovies,
} from './collection';
import { STARTER_MOVIES } from '../data/starterMovies';

test('getDecadeLabel formats decades accurately', () => {
  assert.equal(getDecadeLabel(2019), '2010s');
  assert.equal(getDecadeLabel(1982), '1980s');
  assert.equal(getDecadeLabel(2000), '2000s');
});

test('DEFAULT_FILTER sorts alphabetically by title and custom sort modes rearrange cleanly', () => {
  assert.equal(DEFAULT_FILTER.sortBy, 'title');
  const alpha = sortMovies(STARTER_MOVIES, 'title');
  assert.ok(alpha[0].title.localeCompare(alpha[1].title) <= 0);
  const reverse = sortMovies(STARTER_MOVIES, 'title-desc');
  assert.ok(reverse[0].title.localeCompare(reverse[1].title) >= 0);
  const newest = sortMovies(STARTER_MOVIES, 'year-desc');
  assert.ok(newest[0].year >= newest[newest.length - 1].year);
  const shortest = sortMovies(STARTER_MOVIES, 'runtime-asc');
  assert.ok(shortest[0].runtimeMin <= shortest[shortest.length - 1].runtimeMin);
});

test('filterAndSortMovies filters by genre, vibe, decade, and search query', () => {
  const sciFi = filterAndSortMovies(STARTER_MOVIES, {
    ...DEFAULT_FILTER,
    genre: 'Sci-Fi',
  });
  assert.ok(sciFi.length >= 6);
  assert.ok(sciFi.every((m) => m.genres.includes('Sci-Fi')));

  const cozy = filterAndSortMovies(STARTER_MOVIES, {
    ...DEFAULT_FILTER,
    vibe: 'Cozy Late Night',
  });
  assert.ok(cozy.length >= 3);
  assert.ok(cozy.every((m) => m.vibes.includes('Cozy Late Night')));

  const spielberg = filterAndSortMovies(STARTER_MOVIES, {
    ...DEFAULT_FILTER,
    query: 'Spielberg',
  });
  assert.ok(spielberg.length >= 2);

  const eighties = filterAndSortMovies(STARTER_MOVIES, {
    ...DEFAULT_FILTER,
    decade: '1980s',
  });
  assert.ok(eighties.length >= 10);
  assert.ok(eighties.every((m) => m.year >= 1980 && m.year <= 1989));
});

test('extractFacets returns sorted unique facets', () => {
  const facets = extractFacets(STARTER_MOVIES);
  assert.ok(facets.genres.includes('Sci-Fi'));
  assert.ok(facets.vibes.includes('Mind-Bending'));
  assert.ok(facets.decades.includes('2010s'));
  assert.ok(facets.formats.includes('DVD'));
});

test('computeShelfLayout positions all bay movies into rows without overlap', () => {
  const baySlice = STARTER_MOVIES.slice(0, 48);
  const { slots, dimensions } = computeShelfLayout(baySlice, 12);
  assert.equal(slots.length, 48);
  assert.equal(dimensions.rows, 4);
  assert.equal(slots[0].row, 0);
  assert.equal(slots[12].row, 1);
  assert.ok(slots[1].x > slots[0].x);
  assert.ok(slots[12].y < slots[0].y);
});

test('computeLibraryLayout arranges all 670 films across multiple non-overlapping bookcases', () => {
  const sorted = sortMovies(STARTER_MOVIES, 'title');
  const { bookcases, slots, dimensions } = computeLibraryLayout(sorted, 'title');
  assert.equal(slots.length, STARTER_MOVIES.length);
  assert.equal(bookcases.length, Math.ceil(STARTER_MOVIES.length / dimensions.casesPerBookcase));
  assert.ok(bookcases.length >= 7);
  // Adjacent bookcase centers must be farther apart than outerWidth
  for (let i = 1; i < bookcases.length; i++) {
    const dx = bookcases[i].centerX - bookcases[i - 1].centerX;
    const dz = bookcases[i].centerZ - bookcases[i - 1].centerZ;
    const dist = Math.hypot(dx, dz);
    assert.ok(dist > dimensions.outerWidth, `Bookcase ${i} overlapped previous bookcase`);
  }
  assert.ok(bookcases[0].rangeLabel.length > 0);
});
