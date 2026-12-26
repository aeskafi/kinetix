import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAniCliCommand,
  buildMpvCommand,
  decodeAllAnimeSourceUrl,
  parseM3u8Variants,
  parseMiruroEpisodesHtml,
  parseMiruroSearchHtml,
  parseMiruroTracksHtml,
  sortAnimeSourcesByQuality,
  stripHtmlTags,
} from '../electron/services/anime/animeService';

describe('AnimeService — ani-cli & Miruro Parsers', () => {
  it('parses Miruro search HTML items with AniList/MAL IDs and sub/dub counts', () => {
    const sample = `items:[{id:"DUGBASzhpiMhAKoYon5sQMtd8DkPdk3-",external_ids:{mal:["1735"],anilist:["1735"]},title:{romaji:"NARUTO: Shippuuden",english:"Naruto: Shippuden"},episode_count:500,episode_counts:{raw:500,sub:500,dub:500}}],entityItems:[]`;
    const shows = parseMiruroSearchHtml(sample);
    assert.equal(shows.length, 1);
    assert.equal(shows[0].id, 'DUGBASzhpiMhAKoYon5sQMtd8DkPdk3-');
    assert.equal(shows[0].anilistId, '1735');
    assert.equal(shows[0].malId, '1735');
    assert.equal(shows[0].subCount, 500);
    assert.equal(shows[0].dubCount, 500);
  });

  it('parses sorted unique episode numbers from Miruro watch HTML', () => {
    const html = `foo,number:3;bar,number:1,baz{number:2.5,qux,number:3}`;
    assert.deepEqual(parseMiruroEpisodesHtml(html), ['1', '2.5', '3']);
  });

  it('parses Miruro tracks HTML and extracts headers and HLS stream URLs', () => {
    const html = `tracks:[{track:"ssub",providers:[{provider:"sun",servers:[{server:"icarus-1",headers:{Origin:"https://ultracloud.cc",Referer:"https://ultracloud.cc/"},streams:[{url:"https://cdn.example.com/master.m3u8",format:"hls",quality:null}]}]}]}],config:{}`;
    const entries = parseMiruroTracksHtml(html, 'sub');
    assert.equal(entries.length, 1);
    assert.equal(entries[0].format, 'hls');
    assert.equal(entries[0].origin, 'https://ultracloud.cc');
    assert.equal(entries[0].referer, 'https://ultracloud.cc/');
    assert.equal(entries[0].url, 'https://cdn.example.com/master.m3u8');
  });

  it('parses HLS master playlist variants and resolves relative URIs', () => {
    const m3u8 = [
      '#EXTM3U',
      '#EXT-X-STREAM-INF:BANDWIDTH=800000,RESOLUTION=1280x720',
      '720/index.m3u8',
      '#EXT-X-STREAM-INF:BANDWIDTH=2500000,RESOLUTION=1920x1080',
      '/abs/1080.m3u8',
    ].join('\n');
    const variants = parseM3u8Variants(m3u8, 'https://cdn.example.com/v/master.m3u8?token=abc');
    assert.deepEqual(variants, [
      { quality: '720p', url: 'https://cdn.example.com/v/720/index.m3u8' },
      { quality: '1080p', url: 'https://cdn.example.com/abs/1080.m3u8' },
    ]);
  });

  it('decodes XOR-0x38 hex-encoded AllAnime source URLs and upgrades /clock to /clock.json', () => {
    const plain = '/clock?id=123';
    const encoded =
      '--' +
      Array.from(plain)
        .map((ch) => (ch.charCodeAt(0) ^ 0x38).toString(16).padStart(2, '0'))
        .join('');

    assert.equal(decodeAllAnimeSourceUrl(encoded), '/clock.json?id=123');
    assert.equal(
      decodeAllAnimeSourceUrl('https://example.com/video.mp4'),
      'https://example.com/video.mp4'
    );
    assert.equal(decodeAllAnimeSourceUrl(''), '');
  });

  it('builds safe ani-cli and mpv commands with quality, dub, origin, and episode flags', () => {
    const cmd = buildAniCliCommand({
      title: "Frieren: Beyond Journey's End",
      episode: '12',
      audio: 'dub',
      quality: '1080p',
    });
    assert.ok(cmd.startsWith('ani-cli -q 1080 --dub -e 12 '));
    assert.ok(cmd.includes('Frieren'));

    const mpv = buildMpvCommand(
      'https://cdn.example.com/ep1.m3u8',
      'Frieren Ep 1',
      'https://ultracloud.cc/',
      'https://ultracloud.cc'
    );
    assert.ok(mpv.includes('mpv --force-window=immediate'));
    assert.ok(mpv.includes('Referer: https://ultracloud.cc/,Origin: https://ultracloud.cc'));
    assert.ok(mpv.includes('https://cdn.example.com/ep1.m3u8'));
  });

  it('sorts stream sources by preferred quality and favors direct MP4 over HLS', () => {
    const sources = [
      {
        provider: 'HlsHost',
        url: 'https://a/1080.m3u8',
        quality: '1080p',
        type: 'hls' as const,
        audio: 'sub' as const,
      },
      {
        provider: 'Mp4Host',
        url: 'https://b/720.mp4',
        quality: '720p',
        type: 'mp4' as const,
        audio: 'sub' as const,
      },
      {
        provider: 'Mp4Hd',
        url: 'https://c/1080.mp4',
        quality: '1080p',
        type: 'mp4' as const,
        audio: 'sub' as const,
      },
    ];

    const best = sortAnimeSourcesByQuality(sources, 'best');
    assert.equal(best[0].url, 'https://c/1080.mp4');
    assert.equal(best[1].url, 'https://a/1080.m3u8');

    const q720 = sortAnimeSourcesByQuality(sources, '720p');
    assert.equal(q720[0].url, 'https://b/720.mp4');

    const worst = sortAnimeSourcesByQuality(sources, 'worst');
    assert.equal(worst[0].url, 'https://b/720.mp4');
  });

  it('strips HTML tags and entities from AniList synopses', () => {
    assert.equal(
      stripHtmlTags('Hello <i>world</i>!<br><br>Peace &amp; love.'),
      'Hello world! Peace & love.'
    );
  });
});
