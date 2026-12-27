import React from 'react';
import { Globe, LogOut, Monitor, Settings, Volume2, VolumeX, X } from 'lucide-react';
import { GraphicsQuality, Language, LocalSettings, UserProfile } from '../../types/game';
import { t } from '../../i18n';

interface Props {
  lang: Language;
  user: UserProfile;
  settings: LocalSettings;
  onUpdateSettings: (next: LocalSettings) => void;
  onLogout: () => void;
  onClose: () => void;
}

export function SettingsView({ lang, user, settings, onUpdateSettings, onLogout, onClose }: Props) {
  return (
    <div className="modal-backdrop">
      <div className="modal-panel" style={{ width: 'min(480px, 100%)' }}>
        <div className="modal-header">
          <h2 className="modal-title">
            <Settings size={22} /> {t(lang, 'settings')}
          </h2>
          <button type="button" className="close-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Language */}
          <div style={{ background: 'rgba(255,255,255,0.06)', borderRadius: 16, padding: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontFamily: 'var(--font-display)', marginBottom: 10 }}>
              <Globe size={18} color="#38bdf8" /> {t(lang, 'language')}
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className={`game-btn ${settings.language === 'tr' ? 'btn-gold' : 'btn-ghost'}`}
                style={{ flex: 1, padding: 10 }}
                onClick={() => onUpdateSettings({ ...settings, language: 'tr' })}
              >
                🇹🇷 Türkçe
              </button>
              <button
                type="button"
                className={`game-btn ${settings.language === 'en' ? 'btn-mp' : 'btn-ghost'}`}
                style={{ flex: 1, padding: 10 }}
                onClick={() => onUpdateSettings({ ...settings, language: 'en' })}
              >
                🇬🇧 English
              </button>
            </div>
          </div>

          {/* Sound */}
          <div style={{ background: 'rgba(255,255,255,0.06)', borderRadius: 16, padding: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontFamily: 'var(--font-display)' }}>
                {settings.muted ? <VolumeX size={18} color="#f87171" /> : <Volume2 size={18} color="#4ade80" />}
                {t(lang, 'soundEffects')}
              </div>
              <button
                type="button"
                className={`game-btn ${settings.muted ? 'btn-rose' : 'btn-play'}`}
                style={{ padding: '6px 14px', fontSize: 12 }}
                onClick={() => onUpdateSettings({ ...settings, muted: !settings.muted })}
              >
                {settings.muted ? t(lang, 'off') : t(lang, 'on')}
              </button>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.volume}
              onChange={(e) => onUpdateSettings({ ...settings, volume: Number(e.target.value) })}
              style={{ width: '100%' }}
            />
          </div>

          {/* Graphics */}
          <div style={{ background: 'rgba(255,255,255,0.06)', borderRadius: 16, padding: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontFamily: 'var(--font-display)', marginBottom: 10 }}>
              <Monitor size={18} color="#c084fc" /> {t(lang, 'graphicsQuality')}
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              {(['low', 'medium', 'high'] as GraphicsQuality[]).map((q) => (
                <button
                  key={q}
                  type="button"
                  className={`game-btn ${settings.quality === q ? 'btn-violet' : 'btn-ghost'}`}
                  style={{ flex: 1, padding: '8px 6px', fontSize: 12 }}
                  onClick={() => onUpdateSettings({ ...settings, quality: q })}
                >
                  {t(lang, `quality_${q}` as any)}
                </button>
              ))}
            </div>
          </div>

          {/* Economy & account info */}
          <div style={{ fontSize: 12, color: '#bae6fd', background: 'rgba(56,189,248,0.12)', padding: 12, borderRadius: 14, lineHeight: 1.45 }}>
            <div><strong>{t(lang, 'username')}:</strong> {user.username}</div>
            <div style={{ marginTop: 4 }}>{t(lang, 'economyInfo')}</div>
          </div>

          <button type="button" className="game-btn btn-rose" style={{ width: '100%' }} onClick={onLogout}>
            <LogOut size={18} /> {t(lang, 'logout')}
          </button>
        </div>
      </div>
    </div>
  );
}
