import test from 'node:test';
import assert from 'node:assert/strict';
import { getNextVideo, getYouTubeWatchUrl } from '../src/utils/recommendVideo.js';

const v = (youtubeId, category, extra = {}) => ({ id: `video-${youtubeId}`, youtubeId, category, views: 0, chapterNumber: null, publishedAt: '2026-01-01', ...extra });

test('en un curso recomienda la siguiente lección por número, no por orden de la lista', () => {
  const all = [v('c3', 'Curso BambuStudio', { chapterNumber: 3 }), v('c1', 'Curso BambuStudio', { chapterNumber: 1 }), v('x', 'Modelado 3D'), v('c2', 'Curso BambuStudio', { chapterNumber: 2 })];
  assert.equal(getNextVideo(all[1], all).youtubeId, 'c2');
  assert.equal(getNextVideo(all[3], all).youtubeId, 'c3');
});

test('al acabar un curso pasa a un vídeo del mismo tema o al más visto, sin volver a las lecciones', () => {
  const last = v('c2', 'Curso Fusion 360', { chapterNumber: 2 });
  const first = v('c1', 'Curso Fusion 360', { chapterNumber: 1, views: 999 });
  assert.equal(getNextVideo(last, [first, last, v('f', 'Fusion 360'), v('m', 'Láser', { views: 50 })]).youtubeId, 'f');
  assert.equal(getNextVideo(last, [first, last, v('a', 'AMS', { views: 5 }), v('m', 'Láser', { views: 50 })]).youtubeId, 'm');
});

test('fuera de los cursos recorre todo el tema y da la vuelta', () => {
  const all = [v('a', 'Modelado 3D'), v('z', 'AMS'), v('b', 'Modelado 3D'), v('c', 'Modelado 3D')];
  assert.deepEqual([all[0], all[2], all[3]].map((x) => getNextVideo(x, all).youtubeId), ['b', 'c', 'a']);
});

test('nunca recomienda un vídeo programado ni el mismo vídeo', () => {
  const a = v('a', 'AMS');
  assert.equal(getNextVideo(a, [a, v('p', 'AMS', { isScheduled: true })]), null);
  assert.equal(getNextVideo(null, []), null);
});

test('el enlace a YouTube incluye la lista de reproducción si existe', () => {
  assert.equal(getYouTubeWatchUrl({ youtubeId: 'abc' }), 'https://www.youtube.com/watch?v=abc');
  assert.equal(getYouTubeWatchUrl({ youtubeId: 'abc', playlistId: 'PL1' }), 'https://www.youtube.com/watch?v=abc&list=PL1');
});
