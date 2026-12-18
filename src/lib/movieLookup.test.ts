import test from 'node:test';
import assert from 'node:assert/strict';
import { buildImdbJsonpSlug, scoreTitleMatch } from './movieLookup';

test('buildImdbJsonpSlug formats valid single-underscore IMDb JSONP slugs', () => {
  assert.equal(buildImdbJsonpSlug('Inception'), 'inception');
  assert.equal(buildImdbJsonpSlug('The Matrix'), 'the_matrix');
  assert.equal(buildImdbJsonpSlug('Spider-Man: Into the Spider-Verse'), 'spider_man');
  assert.equal(buildImdbJsonpSlug('Dune: Part Two'), 'dune_part');
});

test('scoreTitleMatch ranks exact and prefix matches highest', () => {
  assert.ok(scoreTitleMatch('Inception', 'Inception') > scoreTitleMatch('Inception: Making Of', 'Inception'));
  assert.ok(scoreTitleMatch('Dune: Part Two', 'Dune Part Two') >= 75);
});
