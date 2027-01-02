// Colour themes. Hive's own two are the colours in style.css; the others are the well-known ones from VS Code, and all of them wear the same clothes:
// a theme says only what its author chose (grounds, text, accent, the sixteen terminal colours), the rest of the tokens are worked out from that.
// Text is never taken as it comes: each ink is moved towards black or white until it can be read on every ground it may stand on (READ below).
// Loaded in <head>, so a page is painted in its colours from the first frame on; main.js uses it for the colour of a window
'use strict'

const THEME = (() => {
  // ───────── Colours ─────────
  const rgb = h => { h = h.slice(1); if (h.length === 3) h = [...h].map(c => c + c).join(''); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)) }
  const hex = c => '#' + c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('').toUpperCase()
  const mix = (a, b, p) => { const x = rgb(a), y = rgb(b); return hex(x.map((v, i) => v + (y[i] - v) * p)) }          // p of b in a
  const wash = (c, p) => `rgba(${rgb(c).join(', ')}, ${p})`
  const lum = h => { const [r, g, b] = rgb(h).map(v => ((v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)); return .2126 * r + .7152 * g + .0722 * b }
  const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05) }
  // The colour, or the nearest one on its way to white (dark themes) or black that reads on all of the grounds
  function read(c, grounds, want, dark) {
    const ok = x => grounds.every(g => contrast(x, g) >= want)
    for (let p = 0; p < 1; p += .03) { const x = mix(c, dark ? '#FFFFFF' : '#000000', p); if (ok(x)) return x }
    return dark ? '#FFFFFF' : '#000000'
  }
  // ink: the text itself, on the page and the frame · ink2: text beside it · any: every other text · lit: text on a row that is picked or pressed (ink: litInk) · faint: hints and counts · mark: what is not text, like a dot
  const READ = { ink: 7, litInk: 5.5, ink2: 5.5, any: 4.5, lit: 3.6, faint: 3, mark: 3 }

  // ───────── The list ─────────
  // id, name, grounds and text [page, frame, card, text], accent, terminal colours (black red green yellow blue magenta cyan white, and the same bright). line: borders, where they are to be seen; yellow: for the app, where the terminal's is too loud
  const L_ANSI = '#000000 #CD3131 #107C10 #949800 #0451A5 #BC05BC #0598BC #555555 #666666 #CD3131 #14CE14 #B5BA00 #0451A5 #BC05BC #0598BC #A5A5A5'          // VS Code's own, for themes that name none
  const D_ANSI = '#000000 #CD3131 #0DBC79 #E5E510 #2472C8 #BC3FBC #11A8CD #E5E5E5 #666666 #F14C4C #23D18B #F5F543 #3B8EEA #D670D6 #29B8DB #E5E5E5'
  const t = (id, name, dark, g, acc, ansi, line, yellow) => { const [bg, side, card, ink] = g.split(' '); return { id, name, dark: !!dark, bg, side, card, ink, acc, ansi: ansi.split(' '), line, yellow } }
  const LIST = [
    { id: 'hive', name: 'Hive', dark: false, own: true, bg: '#FDFCFA', side: '#F6F3EC', card: '#FFFFFF', ink: '#2F2D29', acc: '#D97757', hues: ['#D9534A', '#34A853', '#F6C86B', '#4A90D9'] },
    t('light-modern', 'Light Modern', 0, '#FFFFFF #F8F8F8 #FFFFFF #3B3B3B', '#005FB8', L_ANSI),
    t('github-light', 'GitHub Light', 0, '#FFFFFF #F6F8FA #FFFFFF #1F2328', '#0969DA', '#1F2328 #CF222E #116329 #9A6700 #0969DA #8250DF #1B7C83 #59636E #393F46 #A40E26 #1A7F37 #633C01 #218BFF #A475F9 #3192AA #818B98'),
    t('solarized-light', 'Solarized Light', 0, '#FDF6E3 #EEE8D5 #FFFBF0 #586E75', '#268BD2', '#073642 #DC322F #859900 #B58900 #268BD2 #D33682 #2AA198 #EEE8D5 #002B36 #CB4B16 #586E75 #657B83 #839496 #6C71C4 #93A1A1 #FDF6E3'),
    t('quiet-light', 'Quiet Light', 0, '#F5F5F5 #EDEDF0 #FFFFFF #333333', '#705697', '#000000 #AA3731 #448C27 #B58A00 #4B69C6 #7A3E9D #3E8E9E #777777 #666666 #CD3131 #5FA845 #C99E00 #6C86DB #9769DC #4FA9BA #A5A5A5'),
    t('one-light', 'One Light', 0, '#FAFAFA #EAEAEB #FFFFFF #383A42', '#526FFF', '#383A42 #E45649 #50A14F #C18401 #4078F2 #A626A4 #0184BC #A0A1A7 #696C77 #E45649 #50A14F #C18401 #4078F2 #A626A4 #0184BC #FAFAFA'),
    t('catppuccin-latte', 'Catppuccin Latte', 0, '#EFF1F5 #E6E9EF #FBFCFD #4C4F69', '#8839EF', '#5C5F77 #D20F39 #40A02B #DF8E1D #1E66F5 #EA76CB #179299 #ACB0BE #6C6F85 #DE293E #49AF3D #EEA02D #456EFF #FE85D8 #2D9FA8 #BCC0CC'),
    t('rose-pine-dawn', 'Rosé Pine Dawn', 0, '#FAF4ED #F2E9E1 #FFFAF3 #575279', '#B4637A', '#F2E9E1 #B4637A #286983 #EA9D34 #56949F #907AA9 #D7827E #575279 #797593 #B4637A #286983 #EA9D34 #56949F #907AA9 #D7827E #575279'),
    t('gruvbox-light', 'Gruvbox Light', 0, '#FBF1C7 #F2E5BC #FDF8E1 #3C3836', '#AF3A03', '#EBDBB2 #CC241D #98971A #D79921 #458588 #B16286 #689D6A #7C6F64 #928374 #9D0006 #79740E #B57614 #076678 #8F3F71 #427B58 #3C3836'),
    t('ayu-light', 'Ayu Light', 0, '#FCFCFC #F3F4F5 #FFFFFF #5C6166', '#F29718', '#000000 #F06B6C #6CBF43 #E7A100 #21A1E2 #A176CB #4ABC96 #C7C7C7 #686868 #F07171 #86B300 #EBA400 #22A4E6 #A37ACC #4CBF99 #D1D1D1'),
    t('night-owl-light', 'Night Owl Light', 0, '#FBFBFB #F0F0F0 #FFFFFF #403F53', '#2AA298', '#403F53 #DE3D3B #08916A #E0AF02 #288ED7 #D6438A #2AA298 #93A1A1 #403F53 #DE3D3B #08916A #DAAA01 #288ED7 #D6438A #2AA298 #93A1A1'),
    t('contrast-light', 'High Contrast Light', 0, '#FFFFFF #FFFFFF #FFFFFF #000000', '#0F4A85', '#000000 #B5200D #136C13 #6B5300 #0F4A85 #7A1F9E #0B6B7F #555555 #444444 #B5200D #136C13 #6B5300 #0F4A85 #7A1F9E #0B6B7F #666666', '#0F4A85'),

    { id: 'hive-dark', name: 'Hive Dark', dark: true, own: true, bg: '#1F1E1D', side: '#262523', card: '#2B2A28', ink: '#E8E6E1', acc: '#E58B6B', hues: ['#E0685F', '#4FB36A', '#E5B95C', '#4A90D9'] },
    t('dark-modern', 'Dark Modern', 1, '#1F1F1F #181818 #2B2B2B #CCCCCC', '#0078D4', D_ANSI, '', '#CCA700'),
    t('github-dark', 'GitHub Dark', 1, '#0D1117 #010409 #161B22 #F0F6FC', '#4493F8', '#656C76 #FF7B72 #3FB950 #D29922 #58A6FF #BE8FFF #39C5CF #D1D7E0 #9198A1 #FFA198 #56D364 #E3B341 #79C0FF #D2A8FF #56D4DD #F0F6FC'),
    t('monokai', 'Monokai', 1, '#272822 #1E1F1C #34352D #F8F8F2', '#FD971F', '#333333 #C4265E #86B42B #B3B42B #6A7EC8 #8C6BC8 #56ADBC #E3E3DD #666666 #F92672 #A6E22E #E2E22E #819AFF #AE81FF #66D9EF #F8F8F2'),
    t('dracula', 'Dracula', 1, '#282A36 #21222C #343746 #F8F8F2', '#BD93F9', '#21222C #FF5555 #50FA7B #F1FA8C #BD93F9 #FF79C6 #8BE9FD #F8F8F2 #6272A4 #FF6E6E #69FF94 #FFFFA5 #D6ACFF #FF92DF #A4FFFF #FFFFFF'),
    t('one-dark-pro', 'One Dark Pro', 1, '#282C34 #21252B #2F343E #ABB2BF', '#61AFEF', '#3F4451 #E05561 #8CC265 #D18F52 #4AA5F0 #C162DE #42B3C2 #D7DAE0 #4F5666 #FF616E #A5E075 #F0A45D #4DC4FF #DE73FF #4CD1E0 #E6E6E6'),
    t('nord', 'Nord', 1, '#2E3440 #292E39 #3B4252 #D8DEE9', '#88C0D0', '#3B4252 #BF616A #A3BE8C #EBCB8B #81A1C1 #B48EAD #88C0D0 #E5E9F0 #4C566A #BF616A #A3BE8C #EBCB8B #81A1C1 #B48EAD #8FBCBB #ECEFF4'),
    t('tokyo-night', 'Tokyo Night', 1, '#1A1B26 #16161E #232433 #A9B1D6', '#7AA2F7', '#363B54 #F7768E #73DACA #E0AF68 #7AA2F7 #BB9AF7 #7DCFFF #787C99 #363B54 #F7768E #73DACA #E0AF68 #7AA2F7 #BB9AF7 #7DCFFF #ACB0D0'),
    t('catppuccin-mocha', 'Catppuccin Mocha', 1, '#1E1E2E #181825 #2A2A3C #CDD6F4', '#CBA6F7', '#45475A #F38BA8 #A6E3A1 #F9E2AF #89B4FA #F5C2E7 #94E2D5 #A6ADC8 #585B70 #F37799 #89D88B #EBD391 #74A8FC #F2AEDE #6BD7CA #BAC2DE'),
    t('solarized-dark', 'Solarized Dark', 1, '#002B36 #00212B #073642 #93A1A1', '#268BD2', '#073642 #DC322F #859900 #B58900 #268BD2 #D33682 #2AA198 #EEE8D5 #002B36 #CB4B16 #586E75 #657B83 #839496 #6C71C4 #93A1A1 #FDF6E3'),
    t('gruvbox-dark', 'Gruvbox Dark', 1, '#282828 #1D2021 #32302F #EBDBB2', '#FE8019', '#3C3836 #CC241D #98971A #D79921 #458588 #B16286 #689D6A #A89984 #928374 #FB4934 #B8BB26 #FABD2F #83A598 #D3869B #8EC07C #EBDBB2'),
    t('rose-pine', 'Rosé Pine', 1, '#191724 #14121E #26233A #E0DEF4', '#EBBCBA', '#26233A #EB6F92 #31748F #F6C177 #9CCFD8 #C4A7E7 #EBBCBA #E0DEF4 #908CAA #EB6F92 #31748F #F6C177 #9CCFD8 #C4A7E7 #EBBCBA #E0DEF4'),
    t('ayu-dark', 'Ayu Dark', 1, '#10141C #0B0E14 #1A1F29 #BFBDB6', '#E6B450', '#1B1F29 #F06B73 #70BF56 #FDB04C #4FBFFF #D0A1FF #93E2C8 #C7C7C7 #686868 #F07178 #AAD94C #FFB454 #59C2FF #D2A6FF #95E6CB #FFFFFF'),
    t('night-owl', 'Night Owl', 1, '#011627 #01111D #0B2942 #D6DEEB', '#82AAFF', '#011627 #EF5350 #22DA6E #C5E478 #82AAFF #C792EA #21C7A8 #FFFFFF #575656 #EF5350 #22DA6E #FFEB95 #82AAFF #C792EA #7FDBCA #FFFFFF'),
    t('everforest-dark', 'Everforest Dark', 1, '#2D353B #262E33 #374247 #D3C6AA', '#A7C080', '#343F44 #E67E80 #A7C080 #DBBC7F #7FBBB3 #D699B6 #83C092 #D3C6AA #859289 #E67E80 #A7C080 #DBBC7F #7FBBB3 #D699B6 #83C092 #D3C6AA'),
    t('kanagawa', 'Kanagawa', 1, '#1F1F28 #16161D #2A2A37 #DCD7BA', '#7E9CD8', '#16161D #C34043 #76946A #C0A36E #7E9CD8 #957FB8 #6A9589 #C8C093 #727169 #E82424 #98BB6C #E6C384 #7FB4CA #938AA9 #7AA89F #DCD7BA'),
    t('synthwave', 'SynthWave ’84', 1, '#262335 #241B2F #34294F #FFFFFF', '#FF7EDB', '#1B1626 #FE4450 #72F1B8 #F3E70F #03EDF9 #FF7EDB #03EDF9 #E0DDF0 #6D6589 #FE4450 #72F1B8 #FEDE5D #03EDF9 #FF7EDB #03EDF9 #FFFFFF'),
    t('contrast-dark', 'High Contrast', 1, '#000000 #000000 #000000 #FFFFFF', '#F38518', '#000000 #FF6B6B #3FF23F #FFF066 #6CB6FF #E59CFF #5CE6F2 #E5E5E5 #7A7A7A #FF8A8A #7CFF7C #FFF799 #9CCEFF #F0BFFF #94F4FB #FFFFFF', '#6FC3DF'),
  ]
  const byId = id => LIST.find(x => x.id === id)
  const OWN = { light: 'hive', dark: 'hive-dark' }
  const has = (id, dark) => { const x = byId(id); return !!x && x.dark === !!dark }

  // ───────── From a theme to the tokens of style.css, shell.css and chat.css ─────────
  const made = new Map()
  function vars(th) {
    if (th.own) return {}
    if (made.has(th.id)) return made.get(th.id)
    const d = th.dark, { bg, side, card, acc } = th, [, red, green, yellow, blue, purple, cyan] = th.ansi, bright = th.ansi.slice(8)
    const hue = i => (d && contrast(th.ansi[i], bg) < 3 ? bright[i] : th.ansi[i]), R = hue(1), G = hue(2), Y = th.yellow || hue(3), B = hue(4), P = hue(5), C = hue(6)
    const SEL = d ? .15 : .13, ACT = d ? .23 : .21, soft = mix(bg, th.ink, .05), user = mix(mix(bg, th.ink, .06), acc, .07)
    const calm = [bg, side, card, soft, user], lit = [bg, side, card].flatMap(g => [mix(g, acc, SEL), mix(g, acc, ACT)]), ink = read(read(th.ink, [bg, side], READ.ink, d), [...calm, ...lit], READ.litInk, d)
    const text = (c, more = [], want = READ.any) => read(read(c, [...calm, ...more], want, d), lit, READ.lit, d), mark = c => read(c, [bg, side, card], READ.mark, d)
    const tint = (c, p) => mix(bg, c, p), line = th.line || mix(bg, ink, d ? .13 : .11), line2 = th.line || mix(bg, ink, d ? .2 : .18)
    const v = {
      '--bg': bg, '--side': side, '--card': card, '--soft': soft, '--user': user, '--line': line, '--line2': line2, '--track': mix(bg, ink, d ? .24 : .18),
      '--hov': wash(ink, .05), '--sel': wash(acc, SEL), '--act': wash(acc, ACT),
      '--ink': ink, '--ink2': text(mix(ink, bg, .17), [], READ.ink2), '--mute': text(mix(ink, bg, .36)), '--faint': read(mix(ink, bg, .56), calm, READ.faint, d),
      '--honey': Y, '--honey-soft': tint(Y, d ? .13 : .14), '--amber': mark(Y),
    }
    // What to press: the accent with white on it where that reads, moved a little if it has to be; otherwise with dark text
    const white = contrast(acc, '#FFFFFF') >= 3, pri = white ? read(acc, ['#FFFFFF'], READ.any, false) : acc, on = white ? '#FFFFFF' : read(mix(acc, '#000000', .8), [acc], READ.ink, false)
    Object.assign(v, { '--pri': pri, '--pri-h': mix(pri, white ? '#000000' : '#FFFFFF', .12), '--on-pri': on, '--acc': mark(acc), '--clay': mark(acc), '--clay-soft': tint(acc, d ? .18 : .11) })
    v['--clay-ink'] = text(acc, [v['--clay-soft']])
    // A hue as a dot, as a ground, and as text on that ground
    for (const [name, c] of [['red', R], ['green', G], ['blue', B], ['teal', C], ['night', mix(B, P, .5)], ['off', mix(ink, bg, .5)]]) {
      const s = tint(c, d ? .17 : .12)
      v[`--${name}`] = mark(c); v[`--${name}-soft`] = s; v[`--${name}-ink`] = text(c, [s])
    }
    v['--amber-soft'] = tint(Y, d ? .17 : .16); v['--amber-ink'] = text(Y, [v['--amber-soft']])
    v['--team'] = tint(P, d ? .09 : .05); v['--team-line'] = th.line || tint(P, d ? .28 : .2); v['--team-ink'] = text(P, [v['--team']])
    Object.assign(v, { '--g-concept': mark(Y), '--g-entity': mark(B), '--g-comparison': mark(P), '--g-overview': mark(R), '--g-summary': mark(mix(ink, bg, .5)), '--g-edge': th.line || mix(bg, ink, .24) })
    // The chat: what a diff and a status need
    v['--c-ok'] = v['--green']; v['--c-wait'] = v['--amber']; v['--c-err'] = v['--red']
    v['--c-relay'] = tint(P, d ? .16 : .12); v['--c-relay-ink'] = text(P, [v['--c-relay']])
    v['--c-add'] = tint(G, d ? .17 : .14); v['--c-add-ink'] = text(G, [v['--c-add']]); v['--c-del'] = tint(R, d ? .17 : .12); v['--c-del-ink'] = text(R, [v['--c-del']])
    Object.assign(v, { '--h-run': mark(Y), '--h-think': mark(P), '--h-help': mark(mix(R, P, .5)) })
    for (const [k, c] of [['M', Y], ['A', G], ['D', R], ['R', B], ['U', G]]) v[`--git-${k}`] = text(c)
    made.set(th.id, v)
    return v
  }
  const NAMES = ['black', 'red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'white']
  // The terminal's sixteen; what a program prints is moved by xterm itself until it reads (minimumContrastRatio in chat.js)
  const term = th => (th.own ? {} : Object.fromEntries(th.ansi.map((c, i) => [i < 8 ? NAMES[i] : 'bright' + NAMES[i - 8][0].toUpperCase() + NAMES[i - 8].slice(1), c])))
  // Four dots that say what a theme is like: accent, red, green, yellow
  const dots = th => [th.acc, ...(th.own ? th.hues : [1, 2, 3, 4].map(i => (i === 3 && th.yellow) || (th.dark && contrast(th.ansi[i], th.bg) < 3 ? th.ansi[i + 8] : th.ansi[i])))].filter((c, i, l) => l.indexOf(c) === i).slice(0, 4)

  // ───────── What the user chose ─────────
  // mode: as the Mac, or always one of the two; light and dark: the theme for each
  const clean = o => { o = o || {}; return { mode: ['light', 'dark'].includes(o.mode) ? o.mode : 'system', light: has(o.light, false) ? o.light : OWN.light, dark: has(o.dark, true) ? o.dark : OWN.dark } }
  // Picking one shows it: when the Mac is on the other side just now, that side is kept on
  const choose = (o, id, darkNow) => { const x = byId(id); o = clean(o); if (!x) return o; const side = x.dark ? 'dark' : 'light'; return { ...o, [side]: id, mode: o.mode === 'system' && x.dark === !!darkNow ? 'system' : side } }

  // ───────── On a page ─────────
  if (typeof module !== 'undefined' && module.exports) return { LIST, READ, byId, has, vars, term, dots, clean, choose, contrast, mix, read }
  const dark = matchMedia('(prefers-color-scheme: dark)'), root = document.documentElement
  let look = clean(typeof hive !== 'undefined' && hive.look), shown = null, put = []
  const now = () => byId(dark.matches ? look.dark : look.light)          // main.js puts the whole app on the light or the dark side, so this is the side to go by
  function paint() {
    const th = now()
    if (th === shown) return
    for (const k of put) root.style.removeProperty(k)
    const v = vars(th); put = Object.keys(v); shown = th
    for (const k of put) root.style.setProperty(k, v[k])
    root.style.colorScheme = th.dark ? 'dark' : 'light'
    window.dispatchEvent(new Event('hive-theme'))
  }
  dark.addEventListener('change', paint)
  paint()
  return {
    LIST, byId, vars, term, dots, now, look: () => look,
    set(o) { look = clean(o); paint() },
  }
})()

if (typeof module !== 'undefined' && module.exports) module.exports = THEME
