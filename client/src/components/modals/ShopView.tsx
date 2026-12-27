import React, { useMemo, useState } from 'react';
import { Check, Coins, Gift, ShoppingBag, X } from 'lucide-react';
import { CatalogItem, ItemCategory, Language, RarityInfo, RarityKey, UserProfile } from '../../types/game';
import { categoryLabel, t } from '../../i18n';
import { ItemIcon, RARITY_COLORS } from '../ItemIcon';
import { sfx } from '../../lib/sound';

const TABS: (ItemCategory | 'all')[] = [
  'all',
  'species',
  'hair',
  'hat',
  'mask',
  'glasses',
  'neck',
  'back',
  'costume',
  'color',
  'legendary',
];

interface Props {
  lang: Language;
  user: UserProfile;
  items: CatalogItem[];
  rarities: Record<RarityKey, RarityInfo>;
  onBuy: (item: CatalogItem) => Promise<void>;
  onClose: () => void;
}

export function ShopView({ lang, user, items, rarities, onBuy, onClose }: Props) {
  const [cat, setCat] = useState<ItemCategory | 'all'>('all');
  const [rarityFilter, setRarityFilter] = useState<RarityKey | 'all'>('all');
  const [busyId, setBusyId] = useState<string | null>(null);

  const ownedSet = useMemo(() => new Set(user.inventory.map((e) => e.itemId)), [user.inventory]);

  const filtered = useMemo(() => {
    return items.filter((item) => {
      if (item.unlock_source === 'starter') return false;
      if (cat !== 'all' && item.category !== cat) return false;
      if (rarityFilter !== 'all' && item.rarity !== rarityFilter) return false;
      return true;
    });
  }, [items, cat, rarityFilter]);

  const handleBuy = async (item: CatalogItem) => {
    setBusyId(item.id);
    try {
      await onBuy(item);
      sfx.coinMilestone();
    } catch {
      sfx.crash();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-panel">
        <div className="modal-header">
          <h2 className="modal-title">
            <ShoppingBag size={22} /> {t(lang, 'shop')}
          </h2>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div className="hud-pill coin" style={{ padding: '5px 12px', fontSize: 14 }}>
              <Coins size={16} /> {user.coins.toLocaleString()}
            </div>
            <button type="button" className="close-btn" onClick={onClose}>
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="modal-body">
          <div className="cat-tabs">
            {TABS.map((c) => (
              <button
                key={c}
                type="button"
                className={`cat-tab ${cat === c ? 'active' : ''}`}
                onClick={() => {
                  setCat(c);
                  sfx.click();
                }}
              >
                {categoryLabel(lang, c)}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 14 }}>
            {(['all', 'common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic'] as (RarityKey | 'all')[]).map((r) => (
              <button
                key={r}
                type="button"
                className="cat-tab"
                style={{
                  fontSize: 11,
                  padding: '4px 10px',
                  borderColor: r === 'all' ? 'rgba(255,255,255,0.22)' : RARITY_COLORS[r],
                  background:
                    rarityFilter === r ? (r === 'all' ? '#38bdf8' : RARITY_COLORS[r]) : 'rgba(255,255,255,0.05)',
                  color: rarityFilter === r ? '#fff' : '#cbd5e1',
                }}
                onClick={() => setRarityFilter(r)}
              >
                {r === 'all'
                  ? t(lang, 'cat_all')
                  : lang === 'tr'
                    ? rarities[r]?.label_tr
                    : rarities[r]?.label_en}
              </button>
            ))}
          </div>

          <div className="items-grid">
            {filtered.map((item) => {
              const owned = ownedSet.has(item.id);
              const boxOnly = item.price === null || item.unlock_source === 'box';
              const canAfford = !boxOnly && user.coins >= (item.price || 0);
              const rColor = RARITY_COLORS[item.rarity];
              return (
                <div key={item.id} className="item-card" style={{ borderColor: `${rColor}88` }}>
                  <ItemIcon item={item} size={72} />
                  <span className="rarity-chip" style={{ background: rColor }}>
                    {lang === 'tr' ? rarities[item.rarity]?.label_tr : rarities[item.rarity]?.label_en}
                  </span>
                  <div className="item-name">{lang === 'tr' ? item.name_tr : item.name_en}</div>
                  <div className="item-desc">{lang === 'tr' ? item.description_tr : item.description_en}</div>

                  {owned ? (
                    <div
                      className="game-btn btn-ghost"
                      style={{ width: '100%', padding: '8px', fontSize: 12, color: '#4ade80', borderColor: '#4ade80' }}
                    >
                      <Check size={14} /> {t(lang, 'owned')}
                    </div>
                  ) : boxOnly ? (
                    <div
                      className="game-btn btn-violet"
                      style={{ width: '100%', padding: '8px', fontSize: 11, cursor: 'default' }}
                    >
                      <Gift size={14} /> {t(lang, 'boxOnly')}
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={!canAfford || busyId === item.id}
                      className={`game-btn ${canAfford ? 'btn-gold' : 'btn-ghost'}`}
                      style={{ width: '100%', padding: '8px', fontSize: 13 }}
                      onClick={() => handleBuy(item)}
                    >
                      <Coins size={14} /> {busyId === item.id ? '...' : `${item.price} COIN`}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
