/**
 * Tema Parqi — "Direção Fluida".
 *
 * Claro: azul de marca #0647AC sobre neutros frios (#F2F4F7), cartões sem
 * borda, superfícies tonais e sombras suaves.
 * Escuro: laranja #FF6900 como cor de ação sobre #0B0D10, com superfícies
 * elevadas em #15181D / #1D2128. Texto sobre laranja é sempre tinta #111111
 * (contraste AA); sobre azul de marca é branco.
 */

export const LIGHT = {
    primary: '#0647AC',
    primaryDeep: '#053A8C',
    /** Fundo tonal azul (cápsulas ativas, tiles de ícone). */
    primarySoft: '#EAF0FB',
    accent: '#FF6900',
    /** Fundo tonal laranja (destaques, tiles de conquistas). */
    accentSoft: '#FFF1E6',
    /** Texto/ícones sobre a cor primária (azul no claro, laranja no escuro). */
    onPrimary: '#FFFFFF',
    /** Texto/ícones sobre laranja: tinta, para contraste AA. */
    onAccent: '#111111',
    white: '#FFFFFF',
    background: '#F2F4F7',
    card: '#FFFFFF',
    /** Superfície subtil dentro de cartões (factos, inputs, chips). */
    surfaceMuted: '#F5F6F8',
    muted: '#E9EDF3',
    text: '#111111',
    textMuted: '#667085',
    border: '#E4E8EF',
    success: '#146C43',
    successSoft: '#EAF4EE',
    warning: '#B45309',
    warningSoft: '#FFF4E5',
    danger: '#B42318',
    dangerSoft: '#FDECEC',
    /** Cor das sombras (a opacidade varia por elevação). */
    shadow: '#0F172A',
    /** Cartão de identidade azul (perfil). */
    heroBg: '#0647AC',
    heroDeep: '#053A8C',
    /** Cabeçalho de ecrãs empilhados. */
    bar: '#F2F4F7',
    onBar: '#111111',
} as const;

export const DARK: ThemeColors = {
    primary: '#FF6900',
    primaryDeep: '#CC5400',
    primarySoft: '#2B1C10',
    accent: '#FF6900',
    accentSoft: '#2B1C10',
    onPrimary: '#111111',
    onAccent: '#111111',
    white: '#FFFFFF',
    background: '#0B0D10',
    card: '#15181D',
    surfaceMuted: '#1D2128',
    muted: '#1D2128',
    text: '#F4F1EC',
    textMuted: '#9BA3AF',
    border: '#262B33',
    success: '#34D399',
    successSoft: '#10261C',
    warning: '#FBBF24',
    warningSoft: '#2A2114',
    danger: '#F87171',
    dangerSoft: '#2D1717',
    shadow: '#000000',
    heroBg: '#0647AC',
    heroDeep: '#053A8C',
    bar: '#0B0D10',
    onBar: '#F4F1EC',
};

export type ThemeColors = { -readonly [K in keyof typeof LIGHT]: string };
