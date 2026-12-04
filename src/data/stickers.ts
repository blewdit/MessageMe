import type { StickerPackId } from '../types';

export interface StickerItem {
  id: string;
  packId: StickerPackId;
  title: string;
  emoji: string;
  caption: string;
  gradient: string;
  accentColor: string;
}

export interface StickerPack {
  id: StickerPackId;
  title: string;
  badge: string;
  stickers: StickerItem[];
}

export const STICKER_PACKS: StickerPack[] = [
  {
    id: 'stickers_cats',
    title: 'Космические котики',
    badge: '🐾',
    stickers: [
      { id: 'cat_hi', packId: 'stickers_cats', title: 'Мяу-привет', emoji: '🐱', caption: 'МЯУ!', gradient: 'from-amber-400 via-orange-500 to-rose-500', accentColor: '#FFF7ED' },
      { id: 'cat_love', packId: 'stickers_cats', title: 'Влюблённый котик', emoji: '😻', caption: 'ЛАВ', gradient: 'from-pink-500 via-rose-500 to-red-500', accentColor: '#FFF1F2' },
      { id: 'cat_cool', packId: 'stickers_cats', title: 'Космо-кот', emoji: '😎', caption: 'НА СТИЛЕ', gradient: 'from-indigo-500 via-purple-600 to-sky-500', accentColor: '#EEF2FF' },
      { id: 'cat_sleep', packId: 'stickers_cats', title: 'Сонный мур', emoji: '😴', caption: 'ZZZ...', gradient: 'from-slate-700 via-blue-800 to-indigo-900', accentColor: '#F1F5F9' },
      { id: 'cat_shock', packId: 'stickers_cats', title: 'Шок-котик', emoji: '🙀', caption: 'ОГО!', gradient: 'from-violet-500 via-fuchsia-500 to-pink-500', accentColor: '#FAF5FF' },
      { id: 'cat_laugh', packId: 'stickers_cats', title: 'Смех до слёз', emoji: '😹', caption: 'ХА-ХА', gradient: 'from-emerald-400 via-teal-500 to-cyan-600', accentColor: '#ECFDF5' },
      { id: 'cat_kiss', packId: 'stickers_cats', title: 'Мур-чмок', emoji: '😽', caption: 'ЧМОК', gradient: 'from-rose-400 via-pink-500 to-orange-400', accentColor: '#FFF1F2' },
      { id: 'cat_rocket', packId: 'stickers_cats', title: 'Полетели', emoji: '🚀', caption: 'ПОГНАЛИ', gradient: 'from-blue-600 via-cyan-500 to-teal-400', accentColor: '#ECFEFF' },
    ],
  },
  {
    id: 'stickers_memes',
    title: 'Мем-реакции',
    badge: '⚡',
    stickers: [
      { id: 'meme_fire', packId: 'stickers_memes', title: 'Огонь', emoji: '🔥', caption: 'ПУШКА!', gradient: 'from-orange-500 via-red-500 to-amber-500', accentColor: '#FFF7ED' },
      { id: 'meme_100', packId: 'stickers_memes', title: 'Согласен на все 100', emoji: '💯', caption: 'ЖИЗА', gradient: 'from-rose-600 via-pink-600 to-purple-600', accentColor: '#FDF2F8' },
      { id: 'meme_crown', packId: 'stickers_memes', title: 'Легенда', emoji: '👑', caption: 'ТОП-1', gradient: 'from-amber-400 via-yellow-500 to-orange-500', accentColor: '#FEFCE8' },
      { id: 'meme_clown', packId: 'stickers_memes', title: 'Ну ты даёшь', emoji: '🤡', caption: 'КЛАСС', gradient: 'from-fuchsia-500 via-rose-500 to-amber-400', accentColor: '#FDF4FF' },
      { id: 'meme_mindblown', packId: 'stickers_memes', title: 'Взрыв мозга', emoji: '🤯', caption: 'ЧТО?!', gradient: 'from-red-500 via-orange-600 to-yellow-500', accentColor: '#FEF2F2' },
      { id: 'meme_salute', packId: 'stickers_memes', title: 'Респект', emoji: '🫡', caption: 'УВАЖЕНИЕ', gradient: 'from-emerald-500 via-green-600 to-teal-600', accentColor: '#ECFDF5' },
      { id: 'meme_party', packId: 'stickers_memes', title: 'Туса', emoji: '🥳', caption: 'УРА!', gradient: 'from-sky-500 via-indigo-500 to-purple-600', accentColor: '#F0F9FF' },
      { id: 'meme_eyes', packId: 'stickers_memes', title: 'Подглядываю', emoji: '👀', caption: 'ЖДУ...', gradient: 'from-slate-800 via-slate-700 to-blue-900', accentColor: '#F8FAFC' },
    ],
  },
  {
    id: 'stickers_neon',
    title: 'Неоновый вайб',
    badge: '✨',
    stickers: [
      { id: 'neon_bolt', packId: 'stickers_neon', title: 'Заряд', emoji: '⚡', caption: 'ВАЙБ', gradient: 'from-cyan-400 via-blue-600 to-indigo-700', accentColor: '#ECFEFF' },
      { id: 'neon_gem', packId: 'stickers_neon', title: 'Бриллиант', emoji: '💎', caption: 'ЛЮКС', gradient: 'from-sky-400 via-cyan-500 to-blue-600', accentColor: '#F0F9FF' },
      { id: 'neon_music', packId: 'stickers_neon', title: 'На волне', emoji: '🎧', caption: 'БИТ', gradient: 'from-purple-600 via-fuchsia-500 to-cyan-400', accentColor: '#FAF5FF' },
      { id: 'neon_heart', packId: 'stickers_neon', title: 'Неон-сердце', emoji: '🩵', caption: 'ТЕПЛО', gradient: 'from-teal-400 via-sky-500 to-blue-600', accentColor: '#F0FDFA' },
      { id: 'neon_star', packId: 'stickers_neon', title: 'Звезда', emoji: '🌟', caption: 'СИЯЙ', gradient: 'from-amber-400 via-pink-500 to-violet-600', accentColor: '#FFFBEB' },
      { id: 'neon_ghost', packId: 'stickers_neon', title: 'Призрак онлайн', emoji: '👻', caption: 'ТУТ Я', gradient: 'from-indigo-600 via-violet-600 to-fuchsia-500', accentColor: '#EEF2FF' },
      { id: 'neon_alien', packId: 'stickers_neon', title: 'Космос', emoji: '🛸', caption: 'НА СВЯЗИ', gradient: 'from-emerald-500 via-cyan-500 to-blue-600', accentColor: '#ECFDF5' },
      { id: 'neon_peace', packId: 'stickers_neon', title: 'Чиллим', emoji: '✌️', caption: 'ЧИЛЛ', gradient: 'from-pink-500 via-rose-500 to-amber-400', accentColor: '#FFF1F2' },
    ],
  },
];

const ALL_STICKERS_MAP = new Map<string, StickerItem>();
for (const pack of STICKER_PACKS) {
  for (const s of pack.stickers) {
    ALL_STICKERS_MAP.set(s.id, s);
  }
}

export function getStickerById(stickerId?: string | null): StickerItem | null {
  if (!stickerId) return null;
  return ALL_STICKERS_MAP.get(stickerId) || null;
}
