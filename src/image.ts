import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import satori from 'satori';
import { Resvg } from '@resvg/resvg-js';
import { config } from './config.js';

const require = createRequire(import.meta.url);
const font = (w: number) => readFile(require.resolve(`@fontsource/inter/files/inter-latin-${w}-normal.woff`));

const W = 1200, H = 630;
const C = { bg1: '#06142E', bg2: '#0B3B5C', accent: '#38BDF8', accent2: '#FBBF24', text: '#FFFFFF', muted: '#BAE6FD' };

type Node = { type: string; props: Record<string, any> };
const h = (type: string, style: Record<string, any>, children?: any): Node => ({ type, props: { style, children } });

function clockIcon(size: number, color: string, stroke = Math.max(2, size / 12)): Node {
  const inner = size - 2 * stroke;
  const hand = (len: number, deg: number, w: number) => h('div', {
    position: 'absolute', left: 0, top: 0, width: inner, height: inner, display: 'flex', justifyContent: 'center', transform: `rotate(${deg}deg)`,
  }, [h('div', { display: 'flex', marginTop: inner / 2 - len + w / 2, width: w, height: len, borderRadius: w, background: color })]);
  return h('div', { display: 'flex', position: 'relative', width: size, height: size, borderRadius: size / 2, border: `${stroke}px solid ${color}`, flexShrink: 0 },
    [hand(inner * 0.3, 300, stroke), hand(inner * 0.42, 60, Math.max(2, stroke * 0.8))]);
}

export interface ImageText { headline: string; subline: string; category: string; badge?: string }

function layout(t: ImageText): Node {
  const domain = new URL(config.siteUrl).hostname;
  const size = t.headline.length > 34 ? 64 : 76;
  return h('div', {
    width: W, height: H, display: 'flex', position: 'relative', fontFamily: 'Inter', color: C.text,
    backgroundImage: `linear-gradient(145deg, ${C.bg1} 0%, ${C.bg2} 100%)`,
  }, [
    h('div', { position: 'absolute', top: -120, right: -120, display: 'flex' }, [clockIcon(560, 'rgba(56,189,248,0.10)', 28)]),
    h('div', { position: 'absolute', bottom: -260, left: -200, width: 600, height: 600, borderRadius: 300, display: 'flex',
      backgroundImage: 'radial-gradient(circle, rgba(251,191,36,0.16) 0%, rgba(251,191,36,0) 70%)' }),
    h('div', { display: 'flex', flexDirection: 'column', width: W, height: H, padding: '60px 70px', boxSizing: 'border-box', position: 'relative' }, [
      h('div', { display: 'flex', gap: 16, alignItems: 'center' }, [
        h('div', { display: 'flex', alignItems: 'center', gap: 12, padding: '10px 22px', borderRadius: 999,
          background: 'rgba(56,189,248,0.14)', border: `2px solid ${C.accent}`, fontSize: 24, fontWeight: 800, color: C.accent },
          [clockIcon(26, C.accent, 3), h('div', { display: 'flex' }, config.brandName)]),
        h('div', { display: 'flex', fontSize: 22, fontWeight: 600, color: C.muted, textTransform: 'uppercase', letterSpacing: 2 }, t.category),
      ]),
      h('div', { display: 'flex', flexDirection: 'column', marginTop: 'auto', marginBottom: 'auto', gap: 22, maxWidth: 1000 }, [
        h('div', { display: 'flex', fontSize: size, fontWeight: 800, lineHeight: 1.06, letterSpacing: -2 }, t.headline),
        h('div', { display: 'flex', fontSize: 32, color: C.muted, lineHeight: 1.3 }, t.subline),
      ]),
      h('div', { display: 'flex', justifyContent: 'space-between', alignItems: 'center' }, [
        t.badge
          ? h('div', { display: 'flex', padding: '12px 24px', borderRadius: 14, fontSize: 30, fontWeight: 800, color: C.accent2,
              border: `2px solid ${C.accent2}`, background: 'rgba(251,191,36,0.10)' }, t.badge)
          : h('div', { display: 'flex', fontSize: 24, color: C.muted }, 'Free world clock & time zone tools'),
        h('div', { display: 'flex', padding: '14px 28px', borderRadius: 14, fontSize: 28, fontWeight: 800, color: C.bg1,
          backgroundImage: `linear-gradient(90deg, ${C.accent} 0%, ${C.accent2} 100%)` }, domain),
      ]),
    ]),
  ]);
}

export async function renderFeatured(t: ImageText): Promise<Buffer> {
  const fonts = [400, 600, 800].map(async w => ({ name: 'Inter', data: await font(w), weight: w as 400 | 600 | 800, style: 'normal' as const }));
  const svg = await satori(layout(t) as any, { width: W, height: H, fonts: await Promise.all(fonts) });
  return Buffer.from(new Resvg(svg, { fitTo: { mode: 'width', value: W } }).render().asPng());
}
