import React from 'react';
import {
  Crown,
  Flame,
  Glasses,
  Palette,
  Shield,
  Shirt,
  Sparkles,
  Smile,
  Scissors,
  Backpack,
} from 'lucide-react';
import { CatalogItem, RarityKey } from '../types/game';

export const RARITY_COLORS: Record<RarityKey, string> = {
  common: '#94a3b8',
  uncommon: '#22c55e',
  rare: '#3b82f6',
  epic: '#a855f7',
  legendary: '#f59e0b',
  mythic: '#ef4444',
};

export const RARITY_BG: Record<RarityKey, string> = {
  common: 'radial-gradient(circle, rgba(148,163,184,0.38), rgba(30,41,59,0.9))',
  uncommon: 'radial-gradient(circle, rgba(34,197,94,0.42), rgba(15,23,42,0.92))',
  rare: 'radial-gradient(circle, rgba(59,130,246,0.45), rgba(15,23,42,0.92))',
  epic: 'radial-gradient(circle, rgba(168,85,247,0.48), rgba(15,23,42,0.92))',
  legendary: 'radial-gradient(circle, rgba(245,158,11,0.52), rgba(15,23,42,0.92))',
  mythic: 'radial-gradient(circle, rgba(239,68,68,0.58), rgba(15,23,42,0.92))',
};

export function ItemIcon({ item, size = 72 }: { item: CatalogItem; size?: number }) {
  const c1 = item.primary_color || '#34d399';
  const c2 = item.secondary_color || '#fef3c7';
  const c3 = item.accent_color || '#059669';

  const renderGraphic = () => {
    if (item.category === 'species') {
      return (
        <svg viewBox="0 0 64 64" width={size * 0.8} height={size * 0.8}>
          <path d="M18 46 Q10 46 8 38 Q16 38 20 34" fill={c1} stroke={c3} strokeWidth="2.5" strokeLinejoin="round" />
          <ellipse cx="32" cy="37" rx="16" ry="15" fill={c1} stroke={c3} strokeWidth="2.5" />
          <ellipse cx="34" cy="40" rx="10" ry="9" fill={c2} />
          <circle cx="38" cy="21" r="13" fill={c1} stroke={c3} strokeWidth="2.5" />
          <rect x="42" y="17" width="14" height="10" rx="5" fill={c1} stroke={c3} strokeWidth="2.5" />
          <circle cx="40" cy="19" r="3.5" fill="#fff" />
          <circle cx="41" cy="19" r="2" fill={item.id === 'species_robot' ? '#22d3ee' : '#0f172a'} />
          <polygon points="22,22 26,14 29,23" fill={c3} />
          <polygon points="18,31 23,25 25,33" fill={c3} />
          <rect x="23" y="48" width="7" height="10" rx="3" fill={c3} />
          <rect x="35" y="48" width="7" height="10" rx="3" fill={c3} />
        </svg>
      );
    }

    if (item.category === 'color') {
      return (
        <svg viewBox="0 0 64 64" width={size * 0.78} height={size * 0.78}>
          <circle cx="24" cy="28" r="16" fill={c1} stroke="#fff" strokeWidth="2.5" />
          <circle cx="42" cy="28" r="13" fill={c2} stroke="#fff" strokeWidth="2.5" />
          <circle cx="33" cy="42" r="12" fill={c3} stroke="#fff" strokeWidth="2.5" />
        </svg>
      );
    }

    if (item.category === 'hat') {
      return (
        <svg viewBox="0 0 64 64" width={size * 0.76} height={size * 0.76}>
          {item.id === 'hat_crown' ? (
            <path d="M10 44 L14 20 L25 32 L32 14 L39 32 L50 20 L54 44 Z" fill={c1} stroke="#fef08a" strokeWidth="2.5" strokeLinejoin="round" />
          ) : item.id === 'hat_wizard' ? (
            <>
              <ellipse cx="32" cy="46" rx="24" ry="7" fill={c1} stroke={c2} strokeWidth="2" />
              <polygon points="16,45 36,10 48,45" fill={c1} stroke={c2} strokeWidth="2" />
              <circle cx="34" cy="30" r="3" fill={c2} />
            </>
          ) : (
            <>
              <ellipse cx="32" cy="43" rx="22" ry="7" fill={c3} />
              <path d="M14 43 Q14 18 32 18 Q50 18 50 43 Z" fill={c1} stroke={c2} strokeWidth="2.5" />
              {item.id === 'hat_beanie' && <circle cx="32" cy="14" r="6" fill={c2} />}
            </>
          )}
        </svg>
      );
    }

    if (item.category === 'glasses') {
      return (
        <svg viewBox="0 0 64 64" width={size * 0.8} height={size * 0.8}>
          <rect x="8" y="24" width="21" height="16" rx={item.id === 'glasses_round' ? 10 : 4} fill={c2} stroke={c1} strokeWidth="3.5" />
          <rect x="35" y="24" width="21" height="16" rx={item.id === 'glasses_round' ? 10 : 4} fill={c2} stroke={c1} strokeWidth="3.5" />
          <line x1="29" y1="30" x2="35" y2="30" stroke={c1} strokeWidth="4" />
        </svg>
      );
    }

    const iconProps = { size: size * 0.5, color: c1, strokeWidth: 2.3 };
    switch (item.category) {
      case 'hair':
        return <Scissors {...iconProps} />;
      case 'mask':
        return <Smile {...iconProps} />;
      case 'neck':
        return <Crown {...iconProps} />;
      case 'back':
        return <Backpack {...iconProps} />;
      case 'costume':
        return <Shirt {...iconProps} />;
      case 'legendary':
        return item.rarity === 'mythic' ? <Flame {...iconProps} /> : <Sparkles {...iconProps} />;
      default:
        return <Shield {...iconProps} />;
    }
  };

  return (
    <div
      className="item-icon-box"
      style={{
        width: size,
        height: size,
        background: RARITY_BG[item.rarity],
        border: `2px solid ${RARITY_COLORS[item.rarity]}`,
        boxShadow: item.rarity === 'legendary' || item.rarity === 'mythic' ? `0 0 18px ${RARITY_COLORS[item.rarity]}66` : undefined,
      }}
    >
      {renderGraphic()}
    </div>
  );
}
