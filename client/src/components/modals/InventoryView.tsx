import React, { useMemo, useState } from 'react';
import { Backpack, Check, X } from 'lucide-react';
import { CatalogItem, ItemCategory, Language, RarityInfo, RarityKey, UserLoadout, UserProfile } from '../../types/game';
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

const SLOT_BY_CATEGORY: Record<ItemCategory, keyof UserLoadout> = {
  species: 'species_id',
  hair: 'hair_id',
  hat: 'hat_id',
  mask: 'mask_id',
  glasses: 'glasses_id',
  neck: 'neck_id',
  back: 'back_id',
  costume: 'costume_id',
  color: 'color_preset_id',
  legendary: 'legendary_id',
};

interface Props {
  lang: Language;
  user: UserProfile;
  items: CatalogItem[];
  rarities: Record<RarityKey, RarityInfo>;
  onQuickEquip: (item: CatalogItem) => Promise<void>;
  onClose: () => void;
}

export function InventoryView({ lang, user, items, rarities, onQuickEquip, onClose }: Props) {
  const [cat, setCat] = useState<ItemCategory | 'all'>('all');
  const ownedSet = useMemo(() => new Set(user.inventory.map((e) => e.itemId)), [user.inventory]);

  const ownedItems = useMemo(() => {
    return items.filter((item) => ownedSet.has(item.id) && (cat === 'all' || item.category === cat));
  }, [items, ownedSet, cat]);

  const totalPercent = items.length ? Math.round((ownedSet.size / items.length) * 100) : 0;

  return (
    <div className="modal-backdrop">
      <div className="modal-panel">
        <div className="modal-header">
          <div>
            <h2 className="modal-title">
              <Backpack size={22} /> {t(lang, 'inventory')}
            </h2>
            <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 2 }}>
              {t(lang, 'collection')}: {ownedSet.size}/{items.length} ({totalPercent}%)
            </div>
          </div>
          <button type="button" className="close-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          <div className="progress-bar" style={{ height: 10, marginBottom: 14 }}>
            <div className="progress-fill done" style={{ width: `${totalPercent}%` }} />
          </div>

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

          {ownedItems.length === 0 ? (
            <div style={{ textAlign: 'center', padding: 40, color: '#94a3b8', fontWeight: 700 }}>
              {t(lang, 'emptyCategory')}
            </div>
          ) : (
            <div className="items-grid">
              {ownedItems.map((item) => {
                const slot = SLOT_BY_CATEGORY[item.category];
                const isEquipped = user.loadout[slot] === item.id;
                const rColor = RARITY_COLORS[item.rarity];
                return (
                  <div key={item.id} className={`item-card ${isEquipped ? 'equipped' : ''}`}>
                    <ItemIcon item={item} size={70} />
                    <span className="rarity-chip" style={{ background: rColor }}>
                      {lang === 'tr' ? rarities[item.rarity]?.label_tr : rarities[item.rarity]?.label_en}
                    </span>
                    <div className="item-name">{lang === 'tr' ? item.name_tr : item.name_en}</div>
                    <div className="item-desc">{lang === 'tr' ? item.description_tr : item.description_en}</div>
                    <button
                      type="button"
                      className={`game-btn ${isEquipped ? 'btn-ghost' : 'btn-play'}`}
                      style={{ width: '100%', padding: '7px 10px', fontSize: 12 }}
                      onClick={() => {
                        sfx.click();
                        onQuickEquip(item);
                      }}
                    >
                      {isEquipped ? (
                        <>
                          <Check size={14} /> {t(lang, 'equipped')}
                        </>
                      ) : (
                        t(lang, 'equip')
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
