import React, { useEffect, useState } from 'react';
import { Coins, Gift, Sparkles, X } from 'lucide-react';
import { CatalogItem, Language, RarityInfo, RarityKey } from '../types/game';
import { t } from '../i18n';
import { ItemIcon, RARITY_COLORS } from './ItemIcon';
import { sfx } from '../lib/sound';

interface RewardResult {
  rarity: RarityKey;
  item: CatalogItem;
  isDuplicate: boolean;
  duplicateCoins: number;
}

interface Props {
  lang: Language;
  rarities: Record<RarityKey, RarityInfo>;
  onRequestOpen: () => Promise<RewardResult>;
  onClose: () => void;
}

export function RewardBoxModal({ lang, rarities, onRequestOpen, onClose }: Props) {
  const [phase, setPhase] = useState<'ready' | 'shaking' | 'burst' | 'revealed'>('ready');
  const [result, setResult] = useState<RewardResult | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (phase !== 'shaking') return;
    const id = setInterval(() => sfx.boxShake(), 340);
    return () => clearInterval(id);
  }, [phase]);

  const handleOpen = async () => {
    setError('');
    setPhase('shaking');
    try {
      // Server deterministically picks the reward! Animation only reveals server outcome.
      const resPromise = onRequestOpen();
      await new Promise((r) => setTimeout(r, 1500));
      const res = await resPromise;
      setResult(res);
      setPhase('burst');
      await new Promise((r) => setTimeout(r, 420));
      setPhase('revealed');
      sfx.boxReveal(res.rarity);
    } catch (err: any) {
      setError(err.message || 'Hata oluştu');
      setPhase('ready');
      sfx.crash();
    }
  };

  const rInfo = result ? rarities[result.rarity] : null;
  const rColor = result ? RARITY_COLORS[result.rarity] : '#fbbf24';

  return (
    <div className="modal-backdrop" style={{ zIndex: 80 }}>
      <div className="modal-panel" style={{ width: 'min(480px, 100%)', textAlign: 'center' }}>
        <div className="modal-header">
          <h2 className="modal-title">
            <Gift size={22} /> {t(lang, 'boxModalTitle')}
          </h2>
          {phase !== 'shaking' && phase !== 'burst' && (
            <button type="button" className="close-btn" onClick={onClose}>
              <X size={18} />
            </button>
          )}
        </div>

        <div className="modal-body" style={{ padding: '26px 24px 30px' }}>
          {(phase === 'ready' || phase === 'shaking' || phase === 'burst') && (
            <>
              <div
                className={`loot-crate ${phase === 'shaking' ? 'shaking' : ''} ${phase === 'burst' ? 'burst' : ''}`}
              >
                <Gift size={82} color="#fff7ed" strokeWidth={2.2} />
              </div>

              {error && (
                <div style={{ color: '#fca5a5', fontWeight: 700, marginBottom: 12 }}>{error}</div>
              )}

              {phase === 'ready' && (
                <button
                  type="button"
                  className="game-btn btn-gold"
                  style={{ fontSize: 20, padding: '14px 36px', marginTop: 10 }}
                  onClick={handleOpen}
                >
                  <Sparkles size={20} /> {t(lang, 'tapToOpen')}
                </button>
              )}

              {(phase === 'shaking' || phase === 'burst') && (
                <div style={{ fontFamily: 'var(--font-display)', fontSize: 22, color: '#fde047', marginTop: 8 }}>
                  {t(lang, 'opening')}
                </div>
              )}
            </>
          )}

          {phase === 'revealed' && result && (
            <div style={{ animation: 'popIn 0.35s ease' }}>
              <div
                style={{
                  display: 'inline-block',
                  padding: '4px 14px',
                  borderRadius: 999,
                  background: rColor,
                  fontFamily: 'var(--font-display)',
                  fontWeight: 700,
                  fontSize: 13,
                  letterSpacing: 1,
                  textTransform: 'uppercase',
                  marginBottom: 14,
                  boxShadow: `0 0 22px ${rColor}`,
                }}
              >
                {lang === 'tr' ? rInfo?.label_tr || result.rarity : rInfo?.label_en || result.rarity}
              </div>

              <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 14 }}>
                <ItemIcon item={result.item} size={118} />
              </div>

              <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 26, margin: '6px 0' }}>
                {lang === 'tr' ? result.item.name_tr : result.item.name_en}
              </h3>
              <p style={{ fontSize: 13, color: '#cbd5e1', margin: '0 0 14px' }}>
                {lang === 'tr' ? result.item.description_tr : result.item.description_en}
              </p>

              {result.isDuplicate && (
                <div
                  style={{
                    background: 'rgba(251,191,36,0.16)',
                    border: '1.5px solid #fbbf24',
                    borderRadius: 14,
                    padding: '10px 14px',
                    color: '#fde047',
                    fontWeight: 800,
                    fontSize: 14,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    marginBottom: 14,
                  }}
                >
                  <Coins size={18} /> {t(lang, 'duplicateNote')} +{result.duplicateCoins} COIN
                </div>
              )}

              <div>
                <button
                  type="button"
                  className="game-btn btn-play"
                  style={{ fontSize: 18, padding: '12px 34px' }}
                  onClick={onClose}
                >
                  {t(lang, 'awesome')}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
