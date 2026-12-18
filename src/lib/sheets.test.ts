import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractGid,
  extractSpreadsheetId,
  moviesToCsv,
  parseDelimitedText,
  parseRuntimeMinutes,
  rowsToMovies,
} from './sheets';
import { STARTER_MOVIES } from '../data/starterMovies';

test('extractSpreadsheetId parses full Google Sheets URLs and raw IDs', () => {
  const url =
    'https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit#gid=12345';
  assert.equal(
    extractSpreadsheetId(url),
    '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms'
  );
  assert.equal(extractGid(url), '12345');
  assert.equal(
    extractSpreadsheetId('1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms'),
    '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms'
  );
  assert.equal(extractSpreadsheetId('not-an-id'), null);
});

test('parseRuntimeMinutes parses hours/minutes, episode lengths, and split editions', () => {
  assert.equal(parseRuntimeMinutes('2h 9m'), 129);
  assert.equal(parseRuntimeMinutes('1h 38m'), 98);
  assert.equal(parseRuntimeMinutes('43m/episode'), 43);
  assert.equal(parseRuntimeMinutes('1h 28m / 1h 25m'), 88);
  assert.equal(parseRuntimeMinutes('125'), 125);
  assert.equal(parseRuntimeMinutes(''), undefined);
});

test('moviesToCsv and rowsToMovies round-trip cleanly', () => {
  const sample = STARTER_MOVIES.slice(0, 3);
  const csv = moviesToCsv(sample);
  const rows = parseDelimitedText(csv);
  const parsed = rowsToMovies(rows);

  assert.equal(parsed.length, 3);
  assert.equal(parsed[0].title, sample[0].title);
  assert.equal(parsed[0].year, sample[0].year);
  assert.equal(parsed[0].director, sample[0].director);
  assert.deepEqual(parsed[0].genres, sample[0].genres);
  assert.equal(parsed[0].format, sample[0].format);
});

test('rowsToMovies handles flexible custom sheet column names', () => {
  const customRows = [
    ['Movie', 'Released', 'Mood', 'Genre', 'Poster', 'Seen'],
    ['Alien', '1979', 'Late Night', 'Sci-Fi, Horror', 'https://example.com/alien.jpg', 'yes'],
    ['Spirited Away', '2001', 'Cozy', 'Animation', '', 'no'],
  ];
  const parsed = rowsToMovies(customRows);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].title, 'Alien');
  assert.equal(parsed[0].year, 1979);
  assert.equal(parsed[0].watched, true);
  assert.equal(parsed[0].coverUrl, 'https://example.com/alien.jpg');
  assert.equal(parsed[1].watched, false);
});

test('rowsToMovies skips banner row and parses user collection schema', () => {
  const csv = [
    'Movie collection,,,,,,,,,,',
    'Movie title,Year,Genre,Avg rtg Letterboxd,Runtime,Vibe,Notes,Director,Last Watched,Format,Seen',
    '12 Monkeys,1995,sci-fi / thriller,3.90,2h 9m,,,Terry Gilliam,,,FALSE',
    'Breaking Bad Season 1,2008,crime / drama,4.50,47m/episode,,Blu-ray box,Vince Gilligan,,Blu-ray,TRUE',
  ].join('\n');

  const parsed = rowsToMovies(parseDelimitedText(csv));
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].title, '12 Monkeys');
  assert.equal(parsed[0].year, 1995);
  assert.deepEqual(parsed[0].genres, ['Sci-Fi', 'Thriller']);
  assert.equal(parsed[0].runtimeMin, 129);
  assert.equal(parsed[0].userScore, 3.9);
  assert.equal(parsed[0].director, 'Terry Gilliam');
  assert.equal(parsed[0].watched, false);

  assert.equal(parsed[1].runtimeMin, 47);
  assert.equal(parsed[1].format, 'Blu-ray');
  assert.equal(parsed[1].watched, true);
});
