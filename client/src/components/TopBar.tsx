import React from 'react';
import { Coins, Globe, Settings, Trophy } from 'lucide-react';
import { Language, UserProfile } from '../types/game';
import { t } from '../i18n';

function getXpProgress(xp: number) {
  let level = 1;
  let rem = Math.max(0, xp);
  while (rem >= level * 150 && level < 200) {
    rem -= level * 150;
    level += 1;
  }
  const need = level * 150;
  return { level, rem, need, percent: Math.min(100, Math.round((rem / need) * 100)) };
}

interface Props {
  user: UserProfile;
  lang: Language;
  onToggleLang: () => void;
  onOpenSettings: () => void;
}

export function TopBar({ user, lang, onToggleLang, onOpenSettings }: Props) {
  const xpInfo = getXpProgress(user.xp);
  const initial = user.username.slice(0, 1).toUpperCase();

  return (
    <div className="top-bar">
      <div className="profile-pill">
        <div className="avatar-badge">{initial}</div>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
            <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 16 }}>
              {user.username}
            </span>
            <span
              style={{
                background: 'linear-gradient(135deg,#38bdf8,#0284c7)',
                padding: '1px 7px',
                borderRadius: 999,
                fontSize: 11,
                fontWeight: 900,
              }}
            >
              {t(lang, 'level')} {user.level}
            </span>
          </div>
          <div className="xp-track">
            <div className="xp-fill" style={{ width: `${xpInfo.percent}%` }} />
          </div>
        </div>
      </div>

      <div className="stat-pills">
        <div className="hud-pill coin" title={t(lang, 'coins')}>
          <Coins size={18} />
          <span>{user.coins.toLocaleString()}</span>
        </div>
        <div className="hud-pill" style={{ color: '#bae6fd' }} title={t(lang, 'totalScore')}>
          <Trophy size={16} />
          <span>{user.totalScore.toLocaleString()}</span>
        </div>
        <button type="button" className="lang-toggle" onClick={onToggleLang}>
          <Globe size={14} />
          <span>{lang === 'tr' ? 'TR' : 'EN'}</span>
        </button>
        <button
          type="button"
          className="lang-toggle"
          style={{ padding: '7px 10px' }}
          onClick={onOpenSettings}
          title={t(lang, 'settings')}
        >
          <Settings size={16} />
        </button>
      </div>
    </div>
  );
}
