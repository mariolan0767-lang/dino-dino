import React, { useEffect, useState } from 'react';
import { Trophy, X } from 'lucide-react';
import { api } from '../../lib/api';
import { Language, LeaderboardEntry } from '../../types/game';
import { t } from '../../i18n';

type TabKey = 'high_score' | 'weekly' | 'most_played' | 'total_distance';

interface Props {
  lang: Language;
  currentUserId: number;
  onClose: () => void;
}

export function LeaderboardView({ lang, currentUserId, onClose }: Props) {
  const [tab, setTab] = useState<TabKey>('high_score');
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedProfile, setSelectedProfile] = useState<any | null>(null);

  useEffect(() => {
    setLoading(true);
    api
      .getLeaderboard(tab)
      .then((res) => setEntries(res.entries))
      .catch(() => setEntries([]))
      .finally(() => setLoading(false));
  }, [tab]);

  const formatVal = (val: number) => {
    if (tab === 'total_distance') return `${val.toLocaleString()}m`;
    if (tab === 'most_played') return `${val.toLocaleString()} ${t(lang, 'games')}`;
    return `${val.toLocaleString()} pt`;
  };

  const openProfile = async (userId: number) => {
    try {
      const res = await api.getPlayerProfile(userId);
      setSelectedProfile(res.profile);
    } catch {
      // ignore
    }
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-panel" style={{ width: 'min(760px, 100%)' }}>
        <div className="modal-header">
          <h2 className="modal-title">
            <Trophy size={22} /> {t(lang, 'leaderboard')}
          </h2>
          <button type="button" className="close-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          <div className="cat-tabs">
            {(['high_score', 'weekly', 'most_played', 'total_distance'] as TabKey[]).map((k) => (
              <button key={k} type="button" className={`cat-tab ${tab === k ? 'active' : ''}`} onClick={() => setTab(k)}>
                {t(lang, `lb_${k}` as any)}
              </button>
            ))}
          </div>

          {loading ? (
            <div style={{ textAlign: 'center', padding: 40 }}>...</div>
          ) : entries.length === 0 ? (
            <div style={{ textAlign: 'center', padding: 40, color: '#94a3b8' }}>
              {lang === 'tr' ? 'Henüz skor kaydı yok. İlk rekoru sen kır!' : 'No scores yet. Set the first record!'}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {entries.map((e) => (
                <button
                  key={e.userId}
                  type="button"
                  onClick={() => openProfile(e.userId)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    width: '100%',
                    textAlign: 'left',
                    cursor: 'pointer',
                    padding: '11px 14px',
                    borderRadius: 14,
                    border:
                      e.userId === currentUserId
                        ? '2px solid #4ade80'
                        : e.rank <= 3
                          ? '1.5px solid rgba(251,191,36,0.5)'
                          : '1px solid rgba(255,255,255,0.1)',
                    background:
                      e.rank === 1
                        ? 'rgba(251,191,36,0.18)'
                        : e.userId === currentUserId
                          ? 'rgba(74,222,128,0.12)'
                          : 'rgba(15,23,42,0.65)',
                    color: '#fff',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <span style={{ fontFamily: 'var(--font-display)', fontSize: 19, width: 34, textAlign: 'center' }}>
                      {e.rank === 1 ? '🥇' : e.rank === 2 ? '🥈' : e.rank === 3 ? '🥉' : `#${e.rank}`}
                    </span>
                    <div>
                      <div style={{ fontFamily: 'var(--font-display)', fontSize: 16 }}>
                        {e.username}{' '}
                        <span style={{ fontSize: 11, color: '#38bdf8' }}>Sv.{e.level}</span>
                      </div>
                      <div style={{ fontSize: 11, color: '#94a3b8' }}>
                        🏆 {e.mpWins} {t(lang, 'wins')}
                      </div>
                    </div>
                  </div>
                  <div style={{ fontFamily: 'var(--font-display)', fontSize: 17, color: '#fde047' }}>
                    {formatVal(e.value)}
                  </div>
                </button>
              ))}
            </div>
          )}

          {selectedProfile && (
            <div className="modal-backdrop" style={{ zIndex: 90 }} onClick={() => setSelectedProfile(null)}>
              <div className="modal-panel" style={{ width: 'min(400px, 100%)' }} onClick={(e) => e.stopPropagation()}>
                <div className="modal-header">
                  <h3 className="modal-title">{selectedProfile.username}</h3>
                  <button type="button" className="close-btn" onClick={() => setSelectedProfile(null)}>
                    <X size={16} />
                  </button>
                </div>
                <div className="modal-body" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <MiniStat label={t(lang, 'level')} value={`${selectedProfile.level}`} />
                  <MiniStat label={t(lang, 'highScore')} value={`${selectedProfile.highScore}`} />
                  <MiniStat label={t(lang, 'totalScore')} value={`${selectedProfile.totalScore}`} />
                  <MiniStat label={t(lang, 'distance')} value={`${selectedProfile.totalDistance}m`} />
                  <MiniStat label={t(lang, 'games')} value={`${selectedProfile.totalGames}`} />
                  <MiniStat label={t(lang, 'bestStreak')} value={`${selectedProfile.bestStreak}x`} />
                  <MiniStat label={t(lang, 'wins')} value={`${selectedProfile.mpWins}`} />
                  <MiniStat label={t(lang, 'items')} value={`${selectedProfile.itemCount}`} />
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ background: 'rgba(255,255,255,0.07)', borderRadius: 12, padding: 10, textAlign: 'center' }}>
      <div style={{ fontSize: 11, color: '#94a3b8', fontWeight: 800 }}>{label}</div>
      <div style={{ fontFamily: 'var(--font-display)', fontSize: 20, color: '#fde047', marginTop: 2 }}>{value}</div>
    </div>
  );
}
