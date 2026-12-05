// Edit palette.json for all platforms. CSS and Ant Design share its semantic
// roles. Fixed tones are for artwork that keeps its lighting in dark mode.
import source from './palette.json' with { type: 'json' };

const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)).join(' ');
const fixed = {
  ...source.fixed,
  'black-rgb': rgb(source.fixed.black),
  'white-rgb': rgb(source.fixed.white),
  'shadow-rgb': rgb(source.fixed.black),
};
export const palette = {
  light: { ...fixed, ...source.light },
  dark: { ...fixed, ...source.dark },
};

// Vite puts these declarations in the document head before first paint.
// Defining variables on :root also covers menus and dialogs mounted on body.
export function themeStyles(mobile) {
  const rule = mode => {
    const vars = Object.entries(palette[mode]).map(([key, value]) => `--ui-${key}:${value};`).join('');
    return `:root{color-scheme:${mode};${vars}}`;
  };
  return [
    rule('light'),
    mobile ? '' : `@media(prefers-color-scheme:dark){${rule('dark')}}`,
    'html{background:var(--ui-bg);color:var(--ui-text);accent-color:var(--ui-accent)}',
    '::selection{background:var(--ui-accent);color:var(--ui-on-accent)}',
    ':where(a){color:var(--ui-accent)}',
    ':focus-visible{outline-color:var(--ui-focus)}',
  ].join('\n');
}

// Ant generates tinted ramps for named colors and adjusts the seed in dark
// mode. Supply neutral presets and map interaction states after derivation.
const presets = ['blue', 'purple', 'cyan', 'green', 'magenta', 'pink', 'red',
  'orange', 'yellow', 'volcano', 'geekblue', 'gold', 'lime'];

export function antTheme(mode, baseAlgorithm) {
  const p = palette[mode];
  const roles = {
    colorPrimary: p.accent,
    colorInfo: p.accent,
    colorSuccess: p.accent,
    colorWarning: p.muted,
    colorError: p['accent-active'],
  };
  const states = {
    Bg: p.fill, BgHover: p.hover, Border: p.line, BorderHover: p.border,
    Hover: p['accent-hover'], Active: p['accent-active'],
    Text: p.text, TextHover: p['accent-hover'], TextActive: p['accent-active'],
  };
  const colors = {
    ...roles,
    colorPrimaryBg: p.selected,
    colorLink: p.accent, colorLinkHover: p['accent-hover'], colorLinkActive: p['accent-active'],
    colorText: p.text, colorTextSecondary: p.muted, colorTextTertiary: p.muted,
    colorTextQuaternary: p.disabled, colorTextPlaceholder: p.muted,
    colorBgLayout: p.bg, colorBgContainer: p.surface, colorBgElevated: p.raised,
    colorBgSpotlight: p.accent, colorBgSolid: p.accent,
    colorBgSolidHover: p['accent-hover'], colorBgSolidActive: p['accent-active'],
    colorWhite: p['on-accent'],
    colorBorder: p.border, colorBorderSecondary: p.line,
    colorErrorBgActive: p.selected, colorErrorBgFilledHover: p.hover,
    controlItemBgHover: p.hover, controlItemBgActive: p.selected,
    controlOutline: p.focus,
  };
  for (const role of Object.keys(roles)) {
    for (const [state, value] of Object.entries(states)) colors[role + state] ??= value;
  }
  return {
    // Ant treats the empty-table message as disabled text. Keep it readable.
    components: { Table: { colorTextDisabled: p.muted } },
    token: {
      ...Object.fromEntries(presets.map(name => [name, p.accent])),
      ...colors,
      colorBgBase: mode === 'dark' ? p.bg : p.surface,
      colorTextBase: p.text,
      colorShadow: p.black,
    },
    algorithm: token => ({ ...baseAlgorithm(token), ...colors }),
  };
}
