import React, { useState } from 'react';
import { Check, Copy, Crown, Lock, Play, Plus, RefreshCw, Send, Users, Wifi, WifiOff, X } from 'lucide-react';
import { Language, PublicRoomSummary, RoomState, UserProfile } from '../../types/game';
import { t } from '../../i18n';
import { sfx } from '../../lib/sound';

export interface ChatMsg {
  userId: number;
  username: string;
  message: string;
  at: number;
}

interface Props {
  lang: Language;
  user: UserProfile;
  socketConnected: boolean;
  publicRooms: PublicRoomSummary[];
  currentRoom: RoomState | null;
  chatMessages: ChatMsg[];
  onRefreshRooms: () => void;
  onCreateRoom: (payload: { name: string; isPrivate: boolean; maxPlayers: number }) => void;
  onJoinRoom: (code: string) => void;
  onLeaveRoom: () => void;
  onToggleReady: (ready: boolean) => void;
  onStartRace: () => void;
  onSendChat: (text: string) => void;
  onCopyCode: (code: string) => void;
  onClose: () => void;
}

export function MultiplayerView({
  lang,
  user,
  socketConnected,
  publicRooms,
  currentRoom,
  chatMessages,
  onRefreshRooms,
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
  onToggleReady,
  onStartRace,
  onSendChat,
  onCopyCode,
  onClose,
}: Props) {
  const [roomName, setRoomName] = useState(`${user.username}`);
  const [isPrivate, setIsPrivate] = useState(false);
  const [maxPlayers, setMaxPlayers] = useState(6);
  const [joinCode, setJoinCode] = useState('');
  const [chatInput, setChatInput] = useState('');

  const selfPlayer = currentRoom?.players.find((p) => p.userId === user.id);
  const isHost = currentRoom?.hostId === user.id;

  return (
    <div className="modal-backdrop">
      <div className="modal-panel" style={{ width: 'min(860px, 100%)' }}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <h2 className="modal-title">
              <Users size={22} /> {t(lang, 'mpTitle')}
            </h2>
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                fontSize: 11,
                fontWeight: 900,
                padding: '3px 9px',
                borderRadius: 999,
                background: socketConnected ? 'rgba(34,197,94,0.2)' : 'rgba(239,68,68,0.2)',
                color: socketConnected ? '#4ade80' : '#fca5a5',
              }}
            >
              {socketConnected ? <Wifi size={12} /> : <WifiOff size={12} />}
              {socketConnected ? t(lang, 'connected') : t(lang, 'reconnecting')}
            </span>
          </div>
          <button type="button" className="close-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          {!currentRoom ? (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 16 }}>
              {/* Left: Create & Join by code */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div style={{ background: 'rgba(255,255,255,0.06)', borderRadius: 18, padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ fontFamily: 'var(--font-display)', fontSize: 17, color: '#fde047', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Plus size={18} /> {t(lang, 'createRoom')}
                  </div>
                  <input
                    className="input-field"
                    value={roomName}
                    onChange={(e) => setRoomName(e.target.value)}
                    placeholder={t(lang, 'roomName')}
                    maxLength={28}
                  />
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 13, fontWeight: 800, cursor: 'pointer' }}>
                      <input type="checkbox" checked={isPrivate} onChange={(e) => setIsPrivate(e.target.checked)} />
                      <Lock size={14} /> {t(lang, 'privateRoom')}
                    </label>
                    <select
                      className="input-field"
                      style={{ width: 84, padding: '6px 8px', fontSize: 13 }}
                      value={maxPlayers}
                      onChange={(e) => setMaxPlayers(Number(e.target.value))}
                    >
                      {[2, 4, 6, 8].map((n) => (
                        <option key={n} value={n} style={{ color: '#000' }}>
                          {n}p
                        </option>
                      ))}
                    </select>
                  </div>
                  <button
                    type="button"
                    disabled={!socketConnected}
                    className="game-btn btn-play"
                    onClick={() => {
                      sfx.click();
                      onCreateRoom({ name: roomName || user.username, isPrivate, maxPlayers });
                    }}
                  >
                    <Plus size={17} /> {t(lang, 'createRoom')}
                  </button>
                </div>

                <div style={{ background: 'rgba(255,255,255,0.06)', borderRadius: 18, padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ fontFamily: 'var(--font-display)', fontSize: 16, color: '#bae6fd' }}>
                    {t(lang, 'joinByCode')}
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <input
                      className="input-field"
                      style={{ textTransform: 'uppercase', letterSpacing: 2 }}
                      value={joinCode}
                      onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                      placeholder="ABC123"
                      maxLength={8}
                    />
                    <button
                      type="button"
                      disabled={!socketConnected || joinCode.trim().length < 4}
                      className="game-btn btn-mp"
                      onClick={() => {
                        sfx.click();
                        onJoinRoom(joinCode.trim());
                      }}
                    >
                      {t(lang, 'join')}
                    </button>
                  </div>
                </div>
              </div>

              {/* Right: Public Rooms */}
              <div style={{ background: 'rgba(255,255,255,0.06)', borderRadius: 18, padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontFamily: 'var(--font-display)', fontSize: 17, color: '#86efac' }}>
                    {t(lang, 'publicRooms')} ({publicRooms.length})
                  </span>
                  <button type="button" className="game-btn btn-ghost" style={{ padding: '6px 10px', fontSize: 12 }} onClick={onRefreshRooms}>
                    <RefreshCw size={14} /> {t(lang, 'refresh')}
                  </button>
                </div>

                {publicRooms.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: 36, color: '#94a3b8', fontSize: 13, fontWeight: 700 }}>
                    {t(lang, 'noPublicRooms')}
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 300, overflowY: 'auto' }}>
                    {publicRooms.map((r) => (
                      <div
                        key={r.code}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          background: 'rgba(15,23,42,0.65)',
                          borderRadius: 14,
                          padding: '10px 12px',
                          gap: 10,
                        }}
                      >
                        <div>
                          <div style={{ fontFamily: 'var(--font-display)', fontSize: 15 }}>{r.name}</div>
                          <div style={{ fontSize: 11, color: '#94a3b8', fontWeight: 700 }}>
                            {r.code} · {r.playerCount}/{r.maxPlayers} · {t(lang, `status_${r.status}` as any)}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={r.status !== 'waiting' || r.playerCount >= r.maxPlayers}
                          className="game-btn btn-mp"
                          style={{ padding: '7px 14px', fontSize: 12 }}
                          onClick={() => onJoinRoom(r.code)}
                        >
                          {t(lang, 'join')}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* Waiting Room */
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 10,
                  background: 'rgba(56,189,248,0.14)',
                  border: '1.5px solid rgba(56,189,248,0.45)',
                  borderRadius: 16,
                  padding: '12px 16px',
                }}
              >
                <div>
                  <div style={{ fontFamily: 'var(--font-display)', fontSize: 20 }}>
                    {currentRoom.isPrivate && <Lock size={16} style={{ marginRight: 6 }} />}
                    {currentRoom.name}
                  </div>
                  <div style={{ fontSize: 12, color: '#bae6fd', fontWeight: 800 }}>
                    {t(lang, 'roomCode')}:{' '}
                    <span style={{ color: '#fde047', fontSize: 16, letterSpacing: 2 }}>{currentRoom.code}</span>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="button" className="game-btn btn-gold" style={{ padding: '8px 14px', fontSize: 12 }} onClick={() => onCopyCode(currentRoom.code)}>
                    <Copy size={14} /> {t(lang, 'copyCode')}
                  </button>
                  <button type="button" className="game-btn btn-rose" style={{ padding: '8px 14px', fontSize: 12 }} onClick={onLeaveRoom}>
                    {t(lang, 'leaveRoom')}
                  </button>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 14 }}>
                {/* Player List */}
                <div style={{ background: 'rgba(255,255,255,0.06)', borderRadius: 16, padding: 14 }}>
                  <div style={{ fontFamily: 'var(--font-display)', fontSize: 15, marginBottom: 10 }}>
                    {t(lang, 'players')} ({currentRoom.players.length}/{currentRoom.maxPlayers})
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {currentRoom.players.map((p) => (
                      <div
                        key={p.userId}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          background: 'rgba(15,23,42,0.7)',
                          borderRadius: 12,
                          padding: '9px 12px',
                          border: p.userId === user.id ? '1.5px solid #4ade80' : '1px solid rgba(255,255,255,0.1)',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          {p.userId === currentRoom.hostId && <Crown size={15} color="#fbbf24" />}
                          <span style={{ fontFamily: 'var(--font-display)', fontSize: 15 }}>{p.username}</span>
                          <span style={{ fontSize: 11, color: '#94a3b8' }}>Sv.{p.level}</span>
                        </div>
                        <span
                          style={{
                            fontSize: 11,
                            fontWeight: 900,
                            color: !p.connected ? '#f87171' : p.ready || p.userId === currentRoom.hostId ? '#4ade80' : '#94a3b8',
                          }}
                        >
                          {!p.connected
                            ? t(lang, 'disconnected')
                            : p.userId === currentRoom.hostId
                              ? t(lang, 'host')
                              : p.ready
                                ? t(lang, 'ready')
                                : t(lang, 'notReady')}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Room Chat */}
                <div style={{ background: 'rgba(255,255,255,0.06)', borderRadius: 16, padding: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div style={{ fontFamily: 'var(--font-display)', fontSize: 15 }}>Chat</div>
                  <div style={{ flex: 1, minHeight: 120, maxHeight: 180, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 5 }}>
                    {chatMessages.map((m, i) => (
                      <div key={i} style={{ fontSize: 12, background: 'rgba(15,23,42,0.55)', padding: '5px 9px', borderRadius: 8 }}>
                        <strong style={{ color: '#fde047' }}>{m.username}: </strong>
                        <span>{m.message}</span>
                      </div>
                    ))}
                  </div>
                  <form
                    style={{ display: 'flex', gap: 6 }}
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!chatInput.trim()) return;
                      onSendChat(chatInput.trim());
                      setChatInput('');
                    }}
                  >
                    <input
                      className="input-field"
                      style={{ padding: '7px 10px', fontSize: 13 }}
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      placeholder={t(lang, 'sendChat')}
                      maxLength={120}
                    />
                    <button type="submit" className="game-btn btn-mp" style={{ padding: '7px 12px' }}>
                      <Send size={14} />
                    </button>
                  </form>
                </div>
              </div>

              <div style={{ display: 'flex', gap: 10 }}>
                {!isHost && (
                  <button
                    type="button"
                    className={`game-btn ${selfPlayer?.ready ? 'btn-ghost' : 'btn-gold'}`}
                    style={{ flex: 1 }}
                    onClick={() => onToggleReady(!selfPlayer?.ready)}
                  >
                    <Check size={18} /> {selfPlayer?.ready ? t(lang, 'notReady') : t(lang, 'ready')}
                  </button>
                )}
                {isHost && (
                  <button
                    type="button"
                    className="game-btn btn-play"
                    style={{ flex: 1, fontSize: 19 }}
                    disabled={currentRoom.status !== 'waiting'}
                    onClick={onStartRace}
                  >
                    <Play size={20} /> {t(lang, 'startRace')}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
