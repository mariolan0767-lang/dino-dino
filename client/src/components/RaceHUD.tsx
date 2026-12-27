import React from 'react';
import { ArrowDown, ArrowUp, Coins, Flame, Home, Pause, Play, RotateCcw, Trophy, Users } from 'lucide-react';
import { HudSnapshot, NameTagScreenPos } from '../game/engine';
import { Language, RunResult, StandingEntry } from '../types/game';
import { t } from '../i18n';

interface Props {
  lang: Language;
  hud: HudSnapshot;
  isMultiplayer: boolean;
  alivePlayersCount: number;
  totalPlayersCount: number;
  countdown: number | null;
  milestonePopup: number | null;
  nameTags: NameTagScreenPos[];
  paused: boolean;
  gameOver: boolean;
  verifying: boolean;
  runResult: RunResult | null;
  mpStandings: StandingEntry[] | null;
  isRoomHost: boolean;
  onJump: () => void;
  onDuckStart: () => void;
  onDuckEnd: () => void;
  onTogglePause: () => void;
  onPlayAgain: () => void;
  onRematch: () => void;
  onExitToLobby: () => void;
}

export function RaceHUD({
  lang,
  hud,
  isMultiplayer,
  alivePlayersCount,
  totalPlayersCount,
  countdown,
  milestonePopup,
  nameTags,
  paused,
  gameOver,
  verifying,
  runResult,
  mpStandings,
  isRoomHost,
  onJump,
  onDuckStart,
  onDuckEnd,
  onTogglePause,
  onPlayAgain,
  onRematch,
  onExitToLobby,
}: Props) {
  return (
    <>
      {/* Projected floating 3D nameplates for multiplayer racers */}
      {nameTags.map(
        (tag) =>
          tag.visible && (
            <div
              key={tag.userId}
              className={`nametag ${tag.isSelf ? 'self' : ''} ${!tag.alive ? 'dead' : ''}`}
              style={{ left: tag.x, top: tag.y }}
            >
              <span>{tag.username}</span>
              <span style={{ color: '#fde047' }}>{tag.score}</span>
            </div>
          )
      )}

      {/* Top HUD */}
      <div className="race-hud-top">
        <div className="score-cluster">
          <div className="hud-pill" style={{ fontSize: 19, borderColor: '#fde047' }}>
            <Trophy size={18} color="#fde047" />
            <span>{hud.score}</span>
            <span style={{ fontSize: 11, color: '#94a3b8' }}>{t(lang, 'score')}</span>
          </div>
          <div className="hud-pill">
            <span>{hud.distance}m</span>
          </div>
          <div className="hud-pill coin">
            <Coins size={16} />
            <span>+{hud.coinsEarnedPreview}</span>
          </div>
          {hud.streak >= 3 && (
            <div className="hud-pill" style={{ borderColor: '#f97316', color: '#fdba74' }}>
              <Flame size={16} />
              <span>{hud.streak}x</span>
            </div>
          )}
          {isMultiplayer && (
            <div className="hud-pill" style={{ borderColor: '#38bdf8', color: '#bae6fd' }}>
              <Users size={16} />
              <span>
                {alivePlayersCount}/{totalPlayersCount} {t(lang, 'alive')}
              </span>
            </div>
          )}
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          {!isMultiplayer && !gameOver && (
            <button type="button" className="lang-toggle" style={{ padding: '9px 12px' }} onClick={onTogglePause}>
              {paused ? <Play size={16} /> : <Pause size={16} />}
            </button>
          )}
          <button type="button" className="lang-toggle" style={{ padding: '9px 12px' }} onClick={onExitToLobby}>
            <Home size={16} />
          </button>
        </div>
      </div>

      {/* Controls hint bar */}
      {!gameOver && !paused && countdown === null && (
        <div
          style={{
            position: 'fixed',
            bottom: 14,
            left: '50%',
            transform: 'translateX(-50%)',
            padding: '4px 14px',
            borderRadius: 999,
            background: 'rgba(15,23,42,0.45)',
            fontSize: 12,
            fontWeight: 800,
            color: 'rgba(255,255,255,0.85)',
            pointerEvents: 'none',
          }}
        >
          {t(lang, 'controlsHint')}
        </div>
      )}

      {/* Coin milestone toast */}
      {milestonePopup !== null && (
        <div key={milestonePopup} className="milestone-popup">
          🪙 +50 COIN!
        </div>
      )}

      {/* Countdown overlay for multiplayer */}
      {countdown !== null && (
        <div className="countdown-overlay">
          <div key={countdown} className="countdown-number">
            {countdown > 0 ? countdown : 'GO!'}
          </div>
        </div>
      )}

      {/* Mobile touch buttons */}
      {!gameOver && !paused && (
        <div className="mobile-controls">
          <button
            type="button"
            className="touch-btn"
            onPointerDown={(e) => {
              e.preventDefault();
              onDuckStart();
            }}
            onPointerUp={onDuckEnd}
            onPointerLeave={onDuckEnd}
            onPointerCancel={onDuckEnd}
          >
            <ArrowDown size={28} />
            <span>{t(lang, 'duck')}</span>
          </button>
          <button
            type="button"
            className="touch-btn"
            onPointerDown={(e) => {
              e.preventDefault();
              onJump();
            }}
          >
            <ArrowUp size={28} />
            <span>{t(lang, 'jump')}</span>
          </button>
        </div>
      )}

      {/* Solo Pause overlay */}
      {paused && !gameOver && (
        <div className="modal-backdrop">
          <div className="modal-panel" style={{ width: 'min(360px, 100%)', textAlign: 'center' }}>
            <div className="modal-body" style={{ padding: 28, display: 'flex', flexDirection: 'column', gap: 12 }}>
              <h2 className="modal-title" style={{ justifyContent: 'center', fontSize: 28 }}>
                {t(lang, 'paused')}
              </h2>
              <button type="button" className="game-btn btn-play" onClick={onTogglePause}>
                <Play size={18} /> {t(lang, 'resume')}
              </button>
              <button type="button" className="game-btn btn-slate" onClick={onExitToLobby}>
                <Home size={18} /> {t(lang, 'lobby')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Game Over / Multiplayer Standings */}
      {gameOver && (
        <div className="modal-backdrop" style={{ zIndex: 55 }}>
          <div className="modal-panel" style={{ width: 'min(520px, 100%)', textAlign: 'center' }}>
            <div className="modal-header" style={{ justifyContent: 'center' }}>
              <h2 className="modal-title" style={{ fontSize: 28 }}>
                {isMultiplayer && mpStandings ? `🏆 ${t(lang, 'standings')}` : `💥 ${t(lang, 'gameOver')}`}
              </h2>
            </div>
            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {runResult?.isNewRecord && (
                <div
                  style={{
                    display: 'inline-block',
                    margin: '0 auto',
                    padding: '4px 14px',
                    borderRadius: 999,
                    background: 'linear-gradient(90deg,#fbbf24,#f97316)',
                    fontFamily: 'var(--font-display)',
                    fontWeight: 700,
                    fontSize: 13,
                    color: '#451a03',
                  }}
                >
                  ⭐ {t(lang, 'newRecord')}
                </div>
              )}

              {/* Verified stats grid */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
                <StatBox label={t(lang, 'score')} value={String(runResult?.verifiedScore ?? hud.score)} color="#fde047" />
                <StatBox label={t(lang, 'distance')} value={`${runResult?.verifiedDistance ?? hud.distance}m`} color="#bae6fd" />
                <StatBox label={t(lang, 'obstacles')} value={String(runResult?.verifiedObstacles ?? hud.obstaclesPassed)} color="#86efac" />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <StatBox
                  label={t(lang, 'earnedCoins')}
                  value={verifying ? t(lang, 'verifyingRun') : `+${runResult?.coinsEarned ?? hud.coinsEarnedPreview} COIN`}
                  color="#fbbf24"
                />
                <StatBox
                  label={t(lang, 'earnedXp')}
                  value={verifying ? '...' : `+${runResult?.xpEarned ?? 0} XP`}
                  color="#c084fc"
                />
              </div>

              {isMultiplayer && !mpStandings && (
                <div style={{ color: '#bae6fd', fontWeight: 800, fontSize: 14 }}>
                  ⏳ {t(lang, 'spectating')} ({alivePlayersCount} {t(lang, 'alive')})
                </div>
              )}

              {mpStandings && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, textAlign: 'left' }}>
                  {mpStandings.map((s) => (
                    <div
                      key={s.userId}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '9px 12px',
                        borderRadius: 12,
                        background: s.placement === 1 ? 'rgba(251,191,36,0.2)' : 'rgba(255,255,255,0.07)',
                        border: s.placement === 1 ? '1.5px solid #fbbf24' : '1px solid rgba(255,255,255,0.1)',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontFamily: 'var(--font-display)' }}>
                        <span style={{ fontSize: 18 }}>
                          {s.placement === 1 ? '🥇' : s.placement === 2 ? '🥈' : s.placement === 3 ? '🥉' : `#${s.placement}`}
                        </span>
                        <span>{s.username}</span>
                      </div>
                      <div style={{ fontWeight: 800, color: '#fde047' }}>
                        {s.score} pt · {s.distance}m
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div style={{ display: 'flex', gap: 10, marginTop: 6 }}>
                {!isMultiplayer && (
                  <button type="button" className="game-btn btn-play" style={{ flex: 1 }} onClick={onPlayAgain}>
                    <RotateCcw size={18} /> {t(lang, 'playAgain')}
                  </button>
                )}
                {isMultiplayer && mpStandings && isRoomHost && (
                  <button type="button" className="game-btn btn-mp" style={{ flex: 1 }} onClick={onRematch}>
                    <RotateCcw size={18} /> {t(lang, 'rematch')}
                  </button>
                )}
                <button type="button" className="game-btn btn-slate" style={{ flex: 1 }} onClick={onExitToLobby}>
                  <Home size={18} /> {t(lang, 'lobby')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function StatBox({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div style={{ background: 'rgba(255,255,255,0.07)', borderRadius: 14, padding: '10px 8px' }}>
      <div style={{ fontSize: 11, color: '#94a3b8', fontWeight: 800 }}>{label}</div>
      <div style={{ fontFamily: 'var(--font-display)', fontSize: 19, color, marginTop: 2 }}>{value}</div>
    </div>
  );
}
