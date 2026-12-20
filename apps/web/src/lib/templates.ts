import type { PlatformTemplateId } from '@ppv/shared';

export interface TemplateCatalogItem {
  id: PlatformTemplateId;
  name: string;
  tagline: string;
  description: string;
  previewBg: string;
  accentDot: string;
  badge: string;
}

export const TEMPLATE_CATALOG: TemplateCatalogItem[] = [
  {
    id: 'cinema-dark',
    name: 'Obsidian Theater',
    tagline: 'Widescreen Cinema & Gold Accents',
    description:
      'Luxury obsidian theater with 16:9 widescreen hero showcase, amber-gold player controls, and cinematic cards.',
    previewBg: 'bg-gradient-to-br from-[#07080c] via-[#15120d] to-[#1f180b]',
    accentDot: 'bg-amber-400',
    badge: '16:9 Theater',
  },
  {
    id: 'minimal-grid',
    name: 'Editorial Light',
    tagline: 'Crisp Alabaster & Gallery Grid',
    description:
      'Bright editorial magazine layout with hairline borders, clean gallery cards, and a high-contrast light player.',
    previewBg: 'bg-gradient-to-br from-[#faf9f6] via-[#f1efe9] to-[#e5e2da] text-gray-900',
    accentDot: 'bg-zinc-900',
    badge: 'Light Editorial',
  },
  {
    id: 'spotlight-pro',
    name: 'Neon Studio',
    tagline: 'Split Showcase & Playlist Player',
    description:
      'Sleek midnight-indigo studio with electric cyan accents, split featured stage, and a side-playlist player.',
    previewBg: 'bg-gradient-to-br from-[#070913] via-[#101836] to-[#0a2540]',
    accentDot: 'bg-cyan-400',
    badge: 'Studio + Queue',
  },
  {
    id: 'vertical-feed',
    name: 'Pulse Reels',
    tagline: 'Full-Screen Vertical Swipe Feed',
    description:
      'TikTok/Reels-inspired 9:16 vertical swipe stage with floating action rail and mobile-first portrait player.',
    previewBg: 'bg-gradient-to-br from-purple-700/80 via-[#151722] to-[#0b0d10]',
    accentDot: 'bg-purple-400',
    badge: '9:16 Vertical',
  },
  {
    id: 'creator-vault',
    name: 'Emerald Vault',
    tagline: 'VIP Club & Exclusive Drops',
    description:
      'Private VIP vault aesthetic with emerald-jade highlights, featured drop rail, and collector-grade player.',
    previewBg: 'bg-gradient-to-br from-[#07110d] via-[#0c2119] to-[#081510]',
    accentDot: 'bg-emerald-400',
    badge: 'VIP Vault',
  },
  {
    id: 'retro-tv',
    name: 'Broadcast Channel',
    tagline: 'On-Air Channel & Episode Guide',
    description:
      'Live broadcast channel feel with coral-rose accents, On-Air badge, and an episode-guide player layout.',
    previewBg: 'bg-gradient-to-br from-[#140a0e] via-[#261018] to-[#120b0e]',
    accentDot: 'bg-rose-400',
    badge: 'TV Broadcast',
  },
];

export interface PlayerThemeConfig {
  accentHex: string;
  playBtnClass: string;
  rangeAccentClass: string;
  activeSettingClass: string;
  frameClass: string;
}

export function getPlayerTheme(templateId?: string | null): PlayerThemeConfig {
  switch (templateId) {
    case 'cinema-dark':
      return {
        accentHex: '#f59e0b',
        playBtnClass: 'bg-amber-500/95 text-black hover:bg-amber-400 shadow-amber-500/25',
        rangeAccentClass: 'accent-amber-400',
        activeSettingClass: 'bg-amber-500 text-black font-semibold',
        frameClass: 'border-amber-500/20 shadow-[0_0_50px_-15px_rgba(245,158,11,0.25)]',
      };
    case 'minimal-grid':
      return {
        accentHex: '#18181b',
        playBtnClass: 'bg-white/95 text-zinc-900 hover:bg-white shadow-xl',
        rangeAccentClass: 'accent-white',
        activeSettingClass: 'bg-white text-zinc-900 font-semibold',
        frameClass: 'border-zinc-200 shadow-xl',
      };
    case 'spotlight-pro':
      return {
        accentHex: '#06b6d4',
        playBtnClass: 'bg-cyan-500/95 text-slate-950 hover:bg-cyan-400 shadow-cyan-500/30',
        rangeAccentClass: 'accent-cyan-400',
        activeSettingClass: 'bg-cyan-500 text-slate-950 font-semibold',
        frameClass: 'border-cyan-500/25 shadow-[0_0_50px_-15px_rgba(6,182,212,0.3)]',
      };
    case 'vertical-feed':
      return {
        accentHex: '#a855f7',
        playBtnClass: 'bg-purple-600/95 text-white hover:bg-purple-500 shadow-purple-500/30',
        rangeAccentClass: 'accent-purple-500',
        activeSettingClass: 'bg-purple-600 text-white',
        frameClass: 'border-purple-500/25 shadow-[0_0_50px_-15px_rgba(168,85,247,0.3)]',
      };
    case 'creator-vault':
      return {
        accentHex: '#10b981',
        playBtnClass: 'bg-emerald-500/95 text-slate-950 hover:bg-emerald-400 shadow-emerald-500/25',
        rangeAccentClass: 'accent-emerald-400',
        activeSettingClass: 'bg-emerald-500 text-slate-950 font-semibold',
        frameClass: 'border-emerald-500/25 shadow-[0_0_50px_-15px_rgba(16,185,129,0.25)]',
      };
    case 'retro-tv':
      return {
        accentHex: '#f43f5e',
        playBtnClass: 'bg-rose-500/95 text-white hover:bg-rose-400 shadow-rose-500/30',
        rangeAccentClass: 'accent-rose-500',
        activeSettingClass: 'bg-rose-500 text-white font-semibold',
        frameClass: 'border-rose-500/25 shadow-[0_0_50px_-15px_rgba(244,63,94,0.25)]',
      };
    default:
      return {
        accentHex: '#2563eb',
        playBtnClass: 'bg-blue-600/95 text-white hover:bg-blue-500',
        rangeAccentClass: 'accent-blue-500',
        activeSettingClass: 'bg-blue-600 text-white',
        frameClass: 'border-white/10',
      };
  }
}
