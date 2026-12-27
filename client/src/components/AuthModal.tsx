import React, { useState } from 'react';
import { Globe, LogIn, UserPlus } from 'lucide-react';
import { api } from '../lib/api';
import { saveToken } from '../lib/storage';
import { Language, UserProfile } from '../types/game';
import { t } from '../i18n';
import { sfx } from '../lib/sound';

interface Props {
  lang: Language;
  onChangeLang: (lang: Language) => void;
  onSuccess: (user: UserProfile) => void;
}

export function AuthModal({ lang, onChangeLang, onSuccess }: Props) {
  const [mode, setMode] = useState<'login' | 'register'>('register');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (mode === 'register') {
        const res = await api.register({ username, email: email || undefined, password, language: lang });
        saveToken(res.token);
        sfx.coinMilestone();
        onSuccess(res.user);
      } else {
        const res = await api.login({ username, password });
        saveToken(res.token);
        sfx.click();
        onSuccess(res.user);
      }
    } catch (err: any) {
      setError(err.message || 'Bir hata oluştu');
      sfx.crash();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-backdrop" style={{ background: 'rgba(9,14,28,0.52)' }}>
      <div className="modal-panel" style={{ width: 'min(430px, 100%)' }}>
        <div className="modal-header">
          <div>
            <h2 className="modal-title" style={{ fontSize: 28, letterSpacing: 0.6 }}>
              🦖 DINO DINO
            </h2>
            <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 2 }}>{t(lang, 'tagline')}</div>
          </div>
          <button
            type="button"
            className="lang-toggle"
            onClick={() => onChangeLang(lang === 'tr' ? 'en' : 'tr')}
          >
            <Globe size={14} /> {lang.toUpperCase()}
          </button>
        </div>

        <div className="modal-body">
          <p style={{ marginTop: 0, fontSize: 13, color: '#cbd5e1', lineHeight: 1.45 }}>
            {t(lang, 'authSubtitle')}
          </p>

          <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
            <button
              type="button"
              className={`game-btn ${mode === 'register' ? 'btn-gold' : 'btn-ghost'}`}
              style={{ flex: 1, padding: '10px 12px', fontSize: 14 }}
              onClick={() => {
                setMode('register');
                setError('');
                sfx.click();
              }}
            >
              <UserPlus size={16} /> {t(lang, 'register')}
            </button>
            <button
              type="button"
              className={`game-btn ${mode === 'login' ? 'btn-mp' : 'btn-ghost'}`}
              style={{ flex: 1, padding: '10px 12px', fontSize: 14 }}
              onClick={() => {
                setMode('login');
                setError('');
                sfx.click();
              }}
            >
              <LogIn size={16} /> {t(lang, 'login')}
            </button>
          </div>

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div>
              <label style={{ fontSize: 12, fontWeight: 800, color: '#cbd5e1', display: 'block', marginBottom: 5 }}>
                {mode === 'register' ? t(lang, 'username') : t(lang, 'usernameOrEmail')}
              </label>
              <input
                className="input-field"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder={mode === 'register' ? 'DinoMaster' : 'DinoMaster'}
                required
                minLength={3}
                maxLength={60}
              />
            </div>

            {mode === 'register' && (
              <div>
                <label style={{ fontSize: 12, fontWeight: 800, color: '#cbd5e1', display: 'block', marginBottom: 5 }}>
                  {t(lang, 'emailOptional')}
                </label>
                <input
                  className="input-field"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="dino@example.com"
                />
              </div>
            )}

            <div>
              <label style={{ fontSize: 12, fontWeight: 800, color: '#cbd5e1', display: 'block', marginBottom: 5 }}>
                {t(lang, 'password')}
              </label>
              <input
                className="input-field"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••"
                required
                minLength={6}
              />
            </div>

            {error && (
              <div
                style={{
                  background: 'rgba(239,68,68,0.18)',
                  border: '1.5px solid #ef4444',
                  color: '#fecaca',
                  padding: '9px 12px',
                  borderRadius: 12,
                  fontSize: 13,
                  fontWeight: 700,
                }}
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className={`game-btn ${mode === 'register' ? 'btn-play' : 'btn-mp'}`}
              style={{ width: '100%', padding: '14px', fontSize: 17, marginTop: 4 }}
            >
              {loading ? '...' : mode === 'register' ? t(lang, 'register') : t(lang, 'login')}
            </button>
          </form>

          <div style={{ marginTop: 14, textAlign: 'center', fontSize: 12, color: '#94a3b8' }}>
            {mode === 'register' ? '🎁 +150 COIN ' : ''}
            {mode === 'register'
              ? lang === 'tr'
                ? 'hoş geldin bonusu!'
                : 'welcome bonus!'
              : ''}
          </div>
        </div>
      </div>
    </div>
  );
}
