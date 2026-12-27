import React, { useEffect, useState } from 'react';
import { CalendarClock, CheckCircle2, Coins, Gift, Sparkles, X } from 'lucide-react';
import { ChallengesPayload, Language, RarityInfo, RarityKey } from '../../types/game';
import { t } from '../../i18n';
import { RARITY_COLORS } from '../ItemIcon';

function formatCountdown(endsAtIso: string, lang: Language): string {
  const diff = Math.max(0, Date.parse(endsAtIso) - Date.now());
  const d = Math.floor(diff / (24 * 3600 * 1000));
  const h = Math.floor((diff % (24 * 3600 * 1000)) / (3600 * 1000));
  const m = Math.floor((diff % (3600 * 1000)) / (60 * 1000));
  return lang === 'tr' ? `${d}g ${h}sa ${m}dk` : `${d}d ${h}h ${m}m`;
}

interface Props {
  lang: Language;
  data: ChallengesPayload | null;
  rarities: Record<RarityKey, RarityInfo>;
  onOpenRewardBox: () => void;
  onClaimDaily: (missionId: string) => Promise<void>;
  onClose: () => void;
}

export function ChallengeView({ lang, data, rarities, onOpenRewardBox, onClaimDaily, onClose }: Props) {
  const [countdown, setCountdown] = useState('');

  useEffect(() => {
    if (!data?.weekly.endsAt) return;
    const tick = () => setCountdown(formatCountdown(data.weekly.endsAt, lang));
    tick();
    const id = setInterval(tick, 30000);
    return () => clearInterval(id);
  }, [data?.weekly.endsAt, lang]);

  return (
    <div className="modal-backdrop">
      <div className="modal-panel" style={{ width: 'min(780px, 100%)' }}>
        <div className="modal-header">
          <h2 className="modal-title">
            <Gift size={22} /> {t(lang, 'challenge')}
          </h2>
          <button type="button" className="close-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {!data ? (
            <div style={{ textAlign: 'center', padding: 36 }}>...</div>
          ) : (
            <>
              {/* Weekly hero card */}
              <div
                style={{
                  background: 'linear-gradient(135deg, rgba(168,85,247,0.28), rgba(245,158,11,0.24))',
                  border: '2px solid rgba(251,191,36,0.55)',
                  borderRadius: 20,
                  padding: 18,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 12,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ fontSize: 11, fontWeight: 900, color: '#fde047', letterSpacing: 1 }}>
                      {lang === 'tr' ? 'HER PAZARTESİ YENİLENİR' : 'RESETS EVERY MONDAY'}
                    </div>
                    <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 26, margin: '2px 0' }}>
                      {lang === 'tr' ? data.weekly.title_tr : data.weekly.title_en}
                    </h3>
                    <p style={{ margin: 0, fontSize: 13, color: '#e2e8f0' }}>
                      {lang === 'tr' ? data.weekly.description_tr : data.weekly.description_en}
                    </p>
                  </div>

                  <div className="hud-pill" style={{ fontSize: 13 }}>
                    <CalendarClock size={15} color="#fde047" />
                    <span>{t(lang, 'resetsIn')}: {countdown}</span>
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                  {data.weekly.tasks.map((task) => {
                    const pct = Math.min(100, Math.round((task.progress / task.target) * 100));
                    return (
                      <div key={task.id} className="mini-task" style={{ padding: '10px 12px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800, fontSize: 13 }}>
                          <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            {task.done && <CheckCircle2 size={15} color="#4ade80" />}
                            {lang === 'tr' ? task.label_tr : task.label_en}
                          </span>
                          <span style={{ color: task.done ? '#4ade80' : '#fde047' }}>
                            {task.progress} / {task.target}
                          </span>
                        </div>
                        <div className="progress-bar" style={{ height: 9 }}>
                          <div className={`progress-fill ${task.done ? 'done' : ''}`} style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div style={{ display: 'flex', justifyContent: 'center', marginTop: 4 }}>
                  {data.weekly.rewardClaimed ? (
                    <div className="game-btn btn-ghost" style={{ color: '#4ade80', borderColor: '#4ade80' }}>
                      <CheckCircle2 size={18} /> {t(lang, 'boxOpened')}
                    </div>
                  ) : data.weekly.completed ? (
                    <button type="button" className="game-btn btn-gold" style={{ fontSize: 18, padding: '12px 30px' }} onClick={onOpenRewardBox}>
                      <Sparkles size={20} /> {t(lang, 'openBox')}
                    </button>
                  ) : (
                    <div style={{ fontSize: 13, fontWeight: 800, color: '#fef08a' }}>
                      🎁 {lang === 'tr' ? 'Ödül: Rastgele Ödül Kutusu (Tüm görevleri tamamla!)' : 'Reward: Random Reward Box (Complete all tasks!)'}
                    </div>
                  )}
                </div>
              </div>

              {/* Drop rates transparency */}
              <div style={{ background: 'rgba(255,255,255,0.05)', borderRadius: 16, padding: 14 }}>
                <div style={{ fontFamily: 'var(--font-display)', fontSize: 15, color: '#bae6fd', marginBottom: 10 }}>
                  {t(lang, 'dropRates')}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(105px, 1fr))', gap: 8 }}>
                  {data.weekly.dropRates.map((dr) => (
                    <div
                      key={dr.rarity}
                      style={{
                        background: 'rgba(15,23,42,0.7)',
                        border: `1.5px solid ${RARITY_COLORS[dr.rarity]}`,
                        borderRadius: 12,
                        padding: '8px 10px',
                        textAlign: 'center',
                      }}
                    >
                      <div style={{ fontSize: 11, fontWeight: 900, color: RARITY_COLORS[dr.rarity], textTransform: 'uppercase' }}>
                        {lang === 'tr' ? rarities[dr.rarity]?.label_tr : rarities[dr.rarity]?.label_en}
                      </div>
                      <div style={{ fontFamily: 'var(--font-display)', fontSize: 18, marginTop: 2 }}>%{dr.percent}</div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Daily missions */}
              <div style={{ background: 'rgba(255,255,255,0.05)', borderRadius: 16, padding: 14 }}>
                <div style={{ fontFamily: 'var(--font-display)', fontSize: 16, color: '#fde047', marginBottom: 10 }}>
                  {t(lang, 'dailyQuests')}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {data.daily.missions.map((m) => {
                    const pct = Math.min(100, Math.round((m.progress / m.target) * 100));
                    return (
                      <div
                        key={m.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 12,
                          background: 'rgba(15,23,42,0.6)',
                          borderRadius: 14,
                          padding: '10px 14px',
                        }}
                      >
                        <div style={{ flex: 1 }}>
                          <div style={{ fontWeight: 800, fontSize: 13 }}>
                            {lang === 'tr' ? m.label_tr : m.label_en}
                          </div>
                          <div className="progress-bar">
                            <div className={`progress-fill ${m.done ? 'done' : ''}`} style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                        {m.claimed ? (
                          <span style={{ fontSize: 12, fontWeight: 800, color: '#4ade80' }}>{t(lang, 'claimed')}</span>
                        ) : m.done ? (
                          <button
                            type="button"
                            className="game-btn btn-gold"
                            style={{ padding: '7px 14px', fontSize: 12 }}
                            onClick={() => onClaimDaily(m.id)}
                          >
                            <Coins size={14} /> +{m.coins}
                          </button>
                        ) : (
                          <span style={{ fontSize: 12, fontWeight: 800, color: '#94a3b8' }}>
                            {m.progress}/{m.target}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
