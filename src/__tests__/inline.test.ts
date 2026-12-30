import { describe, expect, it } from 'vitest';
import { inlineEverything } from '../../build/inline';

/**
 * The step that makes the one file testers are sent.
 *
 * `scripts/check-singlefile.mjs` opens the real result in a browser. These are
 * the cases a good build never shows it: what happens when something is left
 * over, which has to stop the build rather than ship a page with a hole in it.
 */

const PAGE =
  '<head><script type="module" crossorigin src="/assets/index-a.js"></script>' +
  '<link rel="stylesheet" crossorigin href="/assets/index-a.css"></head><body></body>';

type File = { type: 'chunk'; code: string } | { type: 'asset'; source: string | Uint8Array };

function build(files: Record<string, File>) {
  const bundle: Record<string, File> = { ...files };
  const hook = inlineEverything().generateBundle;
  if (typeof hook !== 'function') throw new Error('the plugin has no generateBundle step');
  const context = {
    error(message: string): never {
      throw new Error(message);
    },
  };
  Reflect.apply(hook, context, [{}, bundle, true]);
  const page = bundle['index.html'];
  return { left: Object.keys(bundle), html: page.type === 'asset' ? String(page.source) : '' };
}

const page = (source: string | Uint8Array = PAGE): File => ({ type: 'asset', source });
const script = (code = 'run()'): File => ({ type: 'chunk', code });
const style = (source: string | Uint8Array = 'b{}'): File => ({ type: 'asset', source });

describe('folding the build into one file', () => {
  it('leaves one page that asks for nothing', () => {
    const { left, html } = build({
      'index.html': page(), 'assets/index-a.js': script('run()'), 'assets/index-a.css': style('b{color:red}'),
    });
    expect(left).toEqual(['index.html']);
    expect(html).toContain('run()');
    expect(html).toContain('b{color:red}');
    expect(html).not.toMatch(/src=|href=/);
  });

  it('keeps code that contains a closing tag, or a dollar sign, in one piece', () => {
    const code = 'const a="</script><b>";const b="$&$1$`"';
    const { html } = build({
      'index.html': page(), 'assets/index-a.js': script(code), 'assets/index-a.css': style('a::after{content:"</style>"}'),
    });
    expect(html.match(/<\/script>/g)).toHaveLength(1);
    expect(html.match(/<\/style>/g)).toHaveLength(1);
    expect(html).toContain('$&$1$`');
  });

  it('refuses code a browser would never find the end of', () => {
    const using = (code: string) => () =>
      build({ 'index.html': page(), 'assets/index-a.js': script(code), 'assets/index-a.css': style() });
    expect(using('const a="<!--";const b="<script>"')).toThrow(/would never run/);
    // Either half alone is harmless, and so is a comment that is closed again.
    expect(using('const b="<script>"')).not.toThrow();
    expect(using('const a="<!--"')).not.toThrow();
    expect(using('const b="<script>";const a="<!--"')).not.toThrow();
    expect(using('const a="<!-- -->";const b="<script>"')).not.toThrow();
  });

  it('reads files handed over as bytes', () => {
    const bytes = (text: string) => new TextEncoder().encode(text);
    const { html } = build({
      'index.html': page(bytes(PAGE)), 'assets/index-a.js': script(), 'assets/index-a.css': style(bytes('b{color:red}')),
    });
    expect(html).toContain('run()');
    expect(html).toContain('b{color:red}');
  });

  it('stops the build rather than leave something behind', () => {
    const good = { 'index.html': page(), 'assets/index-a.js': script(), 'assets/index-a.css': style() };
    expect(() => build({ ...good, 'assets/photo.png': style() })).toThrow(/photo\.png cannot be inlined/);
    expect(() => build({ ...good, 'assets/extra.js': script() })).toThrow(/extra\.js was built but nothing/);
    expect(() => build({ ...good, 'assets/extra.css': style() })).toThrow(/extra\.css was built but nothing/);
    expect(() => build({ 'assets/index-a.js': script() })).toThrow(/no index\.html/);
  });
});
