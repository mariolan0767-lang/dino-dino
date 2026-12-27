import React, { useMemo, useState } from 'react';
import { Palette, RotateCcw, Save, X } from 'lucide-react';
import { CatalogItem, ItemCategory, Language, RarityInfo, RarityKey, UserLoadout, UserProfile } from '../../types/game';
import { categoryLabel, t } from '../../i18n';
import { ItemIcon, RARITY_COLORS } from '../ItemIcon';
import { sfx } from '../../lib/sound';

const CATEGORIES: ItemCategory[] = [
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
  draftLoadout: UserLoadout;
  onChangeDraft: (next: UserLoadout) => void;
  onSave: (next: UserLoadout) => Promise<void>;
  onClose: () => void;
}

export function CustomizeView({ lang, user, items, rarities, draftLoadout, onChangeDraft, onSave, onClose }: Props) {
  const [cat, setCat] = useState<ItemCategory>('species');
  const [saving, setSaving] = useState(false);

  const ownedSet = useMemo(() => new Set(user.inventory.map((e) => e.itemId)), [user.inventory]);

  const catItems = useMemo(
    () => items.filter((i) => i.category === cat && ownedSet.has(i.id)),
    [items, cat, ownedSet]
  );

  const slot = SLOT_BY_CATEGORY[cat];

  const handleToggleItem = (item: CatalogItem) => {
    sfx.click();
    const cur = draftLoadout[slot];
    const next: UserLoadout = { ...draftLoadout };
    if (cat === 'species') {
      next.species_id = item.id;
    } else if (cur === item.id) {
      (next as any)[slot] = null;
    } else {
      (next as any)[slot] = item.id;
    }
    if (cat === 'color') {
      next.custom_primary = null;
      next.custom_belly = null;
      next.custom_accent = null;
    }
    onChangeDraft(next);
  };

  const handleSaveClick = async () => {
    setSaving(true);
    try {
      await onSave(draftLoadout);
      sfx.coinMilestone();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop transparent-side">
      <div className="modal-panel">
        <div className="modal-header">
          <h2 className="modal-title">
            <Palette size={22} /> {t(lang, 'customize')}
          </h2>
          <button type="button" className="close-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ fontSize: 12, color: '#bae6fd', fontWeight: 700 }}>
            {lang === 'tr'
              ? '↔️ Soldaki 3D dinozorunu sürükleyerek döndürebilirsin!'
              : '↔️ Drag the 3D dino on the left to spin and preview!'}
          </div>

          <div className="cat-tabs">
            {CATEGORIES.map((c) => (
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

          {/* Custom RGB color picker inside color tab */}
          {cat === 'color' && (
            <div
              style={{
                background: 'rgba(255,255,255,0.06)',
                borderRadius: 16,
                padding: 12,
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontFamily: 'var(--font-display)', fontSize: 14, color: '#fde047' }}>
                  {t(lang, 'customColors')}
                </span>
                <button
                  type="button"
                  className="game-btn btn-ghost"
                  style={{ padding: '4px 10px', fontSize: 11 }}
                  onClick={() =>
                    onChangeDraft({
                      ...draftLoadout,
                      color_preset_id: null,
                      custom_primary: null,
                      custom_belly: null,
                      custom_accent: null,
                    })
                  }
                >
                  <RotateCcw size={12} /> {t(lang, 'resetColors')}
                </button>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
                <label style={{ fontSize: 11, fontWeight: 800, display: 'flex', flexDirection: 'column', gap: 4 }}>
                  {t(lang, 'primaryColor')}
                  <input
                    type="color"
                    value={draftLoadout.custom_primary || '#34d399'}
                    onChange={(e) => onChangeDraft({ ...draftLoadout, custom_primary: e.target.value })}
                    style={{ width: '100%', height: 34, border: 'none', borderRadius: 8, cursor: 'pointer' }}
                  />
                </label>
                <label style={{ fontSize: 11, fontWeight: 800, display: 'flex', flexDirection: 'column', gap: 4 }}>
                  {t(lang, 'bellyColor')}
                  <input
                    type="color"
                    value={draftLoadout.custom_belly || '#fef3c7'}
                    onChange={(e) => onChangeDraft({ ...draftLoadout, custom_belly: e.target.value })}
                    style={{ width: '100%', height: 34, border: 'none', borderRadius: 8, cursor: 'pointer' }}
                  />
                </label>
                <label style={{ fontSize: 11, fontWeight: 800, display: 'flex', flexDirection: 'column', gap: 4 }}>
                  {t(lang, 'accentColor')}
                  <input
                    type="color"
                    value={draftLoadout.custom_accent || '#059669'}
                    onChange={(e) => onChangeDraft({ ...draftLoadout, custom_accent: e.target.value })}
                    style={{ width: '100%', height: 34, border: 'none', borderRadius: 8, cursor: 'pointer' }}
                  />
                </label>
              </div>
            </div>
          )}

          {catItems.length === 0 ? (
            <div style={{ textAlign: 'center', padding: 36, color: '#94a3b8', fontWeight: 700 }}>
              {t(lang, 'emptyCategory')}
              <div style={{ fontSize: 12, marginTop: 6 }}>
                {lang === 'tr'
                  ? 'Mağazadan veya Haftalık Ödül Kutusundan yeni aksesuarlar kazan!'
                  : 'Unlock new items from the Shop or Weekly Reward Box!'}
              </div>
            </div>
          ) : (
            <div className="items-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))' }}>
              {catItems.map((item) => {
                const isEquipped = draftLoadout[slot] === item.id;
                const rColor = RARITY_COLORS[item.rarity];
                return (
                  <div key={item.id} className={`item-card ${isEquipped ? 'equipped' : ''}`}>
                    <ItemIcon item={item} size={64} />
                    <span className="rarity-chip" style={{ background: rColor }}>
                      {lang === 'tr' ? rarities[item.rarity]?.label_tr : rarities[item.rarity]?.label_en}
                    </span>
                    <div className="item-name">{lang === 'tr' ? item.name_tr : item.name_en}</div>
                    <button
                      type="button"
                      className={`game-btn ${isEquipped ? 'btn-ghost' : 'btn-play'}`}
                      style={{ width: '100%', padding: '7px 10px', fontSize: 12 }}
                      onClick={() => handleToggleItem(item)}
                    >
                      {isEquipped
                        ? cat === 'species'
                          ? t(lang, 'equipped')
                          : t(lang, 'unequip')
                        : t(lang, 'equip')}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div style={{ padding: '14px 20px', borderTop: '1.5px solid rgba(255,255,255,0.12)', display: 'flex', gap: 10 }}>
          <button
            type="button"
            className="game-btn btn-play"
            style={{ flex: 1 }}
            disabled={saving}
            onClick={handleSaveClick}
          >
            <Save size={18} /> {saving ? '...' : t(lang, 'saveLook')}
          </button>
        </div>
      </div>
    </div>
  );
}
