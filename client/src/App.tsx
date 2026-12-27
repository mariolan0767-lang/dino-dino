import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Backpack,
  CalendarCheck,
  Gift,
  Palette,
  Play,
  Settings,
  ShoppingBag,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import { DinoGameEngine, HudSnapshot, NameTagScreenPos } from './game/engine';
import { api } from './lib/api';
import { disconnectSocket, getSocket } from './lib/socket';
import { getSavedSettings, getSavedToken, saveSettings, saveToken } from './lib/storage';
import { sfx } from './lib/sound';
import { t } from './i18n';
import {
  ActiveModal,
  CatalogItem,
  ChallengesPayload,
  Language,
  LocalSettings,
  PublicRoomSummary,
  RarityInfo,
  RarityKey,
  RoomState,
  RunResult,
  StandingEntry,
  UserLoadout,
  UserProfile,
} from './types/game';
import { AuthModal } from './components/AuthModal';
import { TopBar } from './components/TopBar';
import { RaceHUD } from './components/RaceHUD';
import { ToastList, ToastMsg } from './components/Toast';
import { RewardBoxModal } from './components/RewardBoxModal';
import { CustomizeView } from './components/modals/CustomizeView';
import { ShopView } from './components/modals/ShopView';
import { InventoryView } from './components/modals/InventoryView';
import { ChallengeView } from './components/modals/ChallengeView';
import { ChatMsg, MultiplayerView } from './components/modals/MultiplayerView';
import { LeaderboardView } from './components/modals/LeaderboardView';
import { SettingsView } from './components/modals/SettingsView';

const DEFAULT_HUD: HudSnapshot = {
  score: 0,
  distance: 0,
  speed: 15.5,
  obstaclesPassed: 0,
  streak: 0,
  maxStreak: 0,
  coinsEarnedPreview: 0,
  alive: true,
};

export default function App() {
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<DinoGameEngine | null>(null);

  const [settings, setSettings] = useState<LocalSettings>(() => getSavedSettings());
  const lang: Language = settings.language;

  const [booting, setBooting] = useState(true);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [rarities, setRarities] = useState<Record<RarityKey, RarityInfo>>({} as Record<RarityKey, RarityInfo>);
  const [challenges, setChallenges] = useState<ChallengesPayload | null>(null);

  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const [draftLoadout, setDraftLoadout] = useState<UserLoadout | null>(null);
  const [showBoxModal, setShowBoxModal] = useState(false);

  // Gameplay state
  const [inGame, setInGame] = useState(false);
  const [isMpRun, setIsMpRun] = useState(false);
  const [paused, setPaused] = useState(false);
  const [gameOver, setGameOver] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [hud, setHud] = useState<HudSnapshot>(DEFAULT_HUD);
  const [milestonePopup, setMilestonePopup] = useState<number | null>(null);
  const [nameTags, setNameTags] = useState<NameTagScreenPos[]>([]);
  const [runResult, setRunResult] = useState<RunResult | null>(null);
  const activeRunTokenRef = useRef<string | null>(null);

  // Multiplayer state
  const [socketConnected, setSocketConnected] = useState(false);
  const [publicRooms, setPublicRooms] = useState<PublicRoomSummary[]>([]);
  const [currentRoom, setCurrentRoom] = useState<RoomState | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMsg[]>([]);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [mpStandings, setMpStandings] = useState<StandingEntry[] | null>(null);
  const currentRoomRef = useRef<RoomState | null>(null);
  const isMpRunRef = useRef(false);
  const userRef = useRef<UserProfile | null>(null);

  currentRoomRef.current = currentRoom;
  isMpRunRef.current = isMpRun;
  userRef.current = user;

  // Toasts
  const [toasts, setToasts] = useState<ToastMsg[]>([]);
  const toastSeq = useRef(1);
  const addToast = useCallback((text: string, kind: ToastMsg['kind'] = 'info') => {
    const id = toastSeq.current++;
    setToasts((prev) => [...prev.slice(-3), { id, text, kind }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 3200);
  }, []);

  // Apply audio & graphics settings
  useEffect(() => {
    sfx.muted = settings.muted;
    sfx.volume = settings.volume;
    saveSettings(settings);
    engineRef.current?.applyQuality(settings.quality);
  }, [settings]);

  // Mount Three.js engine once
  useEffect(() => {
    if (!canvasHostRef.current) return;
    const engine = new DinoGameEngine(canvasHostRef.current, settings.quality);
    engineRef.current = engine;

    engine.onHudUpdate = (snap) => setHud(snap);
    engine.onMilestone = () => {
      setMilestonePopup(Date.now());
      setTimeout(() => setMilestonePopup(null), 1450);
    };
    engine.onNameTags = (tags) => setNameTags(tags);

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Wire engine callbacks that need fresh refs
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;

    engine.onNetState = (state) => {
      if (!isMpRunRef.current) return;
      getSocket()?.emit('race:state', state);
    };

    engine.onCrash = async (finalSnap) => {
      setGameOver(true);

      if (isMpRunRef.current && currentRoomRef.current) {
        setVerifying(true);
        getSocket()?.emit(
          'race:crashed',
          {
            score: finalSnap.score,
            distance: finalSnap.distance,
            obstaclesPassed: finalSnap.obstaclesPassed,
            maxStreak: finalSnap.maxStreak,
          },
          async (res: any) => {
            setVerifying(false);
            if (res?.reward) {
              setRunResult(res.reward);
            }
            try {
              const me = await api.me();
              setUser(me.user);
              refreshChallenges();
            } catch {
              // ignore
            }
          }
        );
        return;
      }

      // Solo run server verification
      const token = activeRunTokenRef.current;
      activeRunTokenRef.current = null;
      if (!token) return;
      setVerifying(true);
      try {
        const res = await api.finishRun({
          runToken: token,
          score: finalSnap.score,
          distance: finalSnap.distance,
          obstaclesPassed: finalSnap.obstaclesPassed,
          maxStreak: finalSnap.maxStreak,
          jumpCount: finalSnap.jumpCount,
        });
        setRunResult(res);
        if (res.user) setUser(res.user);
        if (res.weeklyUpdate?.newlyCompleted) {
          addToast(
            lang === 'tr'
              ? '🎉 Haftalık Challenge tamamlandı! Ödül kutun hazır!'
              : '🎉 Weekly Challenge completed! Your reward box is ready!',
            'success'
          );
        }
        refreshChallenges();
      } catch (err: any) {
        addToast(err.message || 'Skor doğrulanamadı', 'error');
      } finally {
        setVerifying(false);
      }
    };
  }, [addToast, lang]);

  const refreshChallenges = useCallback(async () => {
    try {
      const data = await api.getChallenges();
      setChallenges(data);
    } catch {
      // ignore if logged out
    }
  }, []);

  // Bootstrap catalog & existing session
  useEffect(() => {
    (async () => {
      try {
        const catRes = await api.getCatalog();
        setCatalog(catRes.items);
        setRarities(catRes.rarities);
        engineRef.current?.setCatalog(catRes.items);

        const tok = getSavedToken();
        if (tok) {
          try {
            const me = await api.me();
            setUser(me.user);
            setDraftLoadout(me.user.loadout);
            if (me.user.language === 'tr' || me.user.language === 'en') {
              setSettings((s) => ({ ...s, language: me.user.language }));
            }
          } catch {
            saveToken(null);
          }
        }
      } catch (err) {
        console.error('Bootstrap error:', err);
      } finally {
        setBooting(false);
      }
    })();
  }, []);

  // Sync user dino look into 3D scene
  useEffect(() => {
    if (!user || !engineRef.current) return;
    engineRef.current.setSelfIdentity(user.id, user.username);
    if (activeModal === 'customize' && draftLoadout) {
      engineRef.current.updateHeroLoadout(draftLoadout);
    } else {
      engineRef.current.updateHeroLoadout(user.loadout);
    }
  }, [user, activeModal, draftLoadout, catalog]);

  // Switch engine camera mode when entering/leaving Customize
  useEffect(() => {
    if (inGame) return;
    engineRef.current?.setMode(activeModal === 'customize' ? 'customize' : 'lobby');
  }, [activeModal, inGame]);

  // Refresh challenges when logged in
  useEffect(() => {
    if (user) {
      refreshChallenges();
    }
  }, [user?.id, refreshChallenges]);

  // Socket.IO lifecycle for authenticated user
  useEffect(() => {
    if (!user) {
      disconnectSocket();
      setSocketConnected(false);
      setCurrentRoom(null);
      return;
    }

    const socket = getSocket();
    if (!socket) return;

    const onConnect = () => setSocketConnected(true);
    const onDisconnect = () => setSocketConnected(false);
    const onRoomsList = (list: PublicRoomSummary[]) => setPublicRooms(list);
    const onRoomState = (room: RoomState) => {
      setCurrentRoom(room);
      if (isMpRunRef.current && room.status === 'racing') {
        engineRef.current?.syncRivals(room.players);
      }
    };
    const onRoomReconnected = (room: RoomState) => {
      setCurrentRoom(room);
      addToast(lang === 'tr' ? 'Odaya yeniden bağlanıldı!' : 'Reconnected to room!', 'success');
    };
    const onRoomChat = (msg: ChatMsg) => {
      setChatMessages((prev) => [...prev.slice(-40), msg]);
    };
    const onCountdown = (payload: { seconds: number; seed: number }) => {
      setActiveModal(null);
      setMpStandings(null);
      setRunResult(null);
      setGameOver(false);
      setPaused(false);
      setInGame(true);
      setIsMpRun(true);
      setCountdown(payload.seconds);
      sfx.countdown(false);

      let c = payload.seconds;
      const timer = setInterval(() => {
        c -= 1;
        if (c > 0) {
          setCountdown(c);
          sfx.countdown(false);
        } else if (c === 0) {
          setCountdown(0);
          sfx.countdown(true);
        } else {
          setCountdown(null);
          clearInterval(timer);
        }
      }, 1000);
    };
    const onRaceStart = (payload: { seed: number; runTokens: Record<number, string> }) => {
      setCountdown(null);
      const uId = userRef.current?.id;
      if (uId && payload.runTokens?.[uId]) {
        activeRunTokenRef.current = payload.runTokens[uId];
      }
      setHud(DEFAULT_HUD);
      setGameOver(false);
      engineRef.current?.startRun(payload.seed, currentRoomRef.current?.players || []);
    };
    const onPlayerUpdate = (data: any) => {
      engineRef.current?.updateRivalState(data);
      setCurrentRoom((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          players: prev.players.map((p) =>
            p.userId === data.userId
              ? { ...p, y: data.y, ducking: data.ducking, score: data.score, distance: data.distance, alive: data.alive }
              : p
          ),
        };
      });
    };
    const onPlayerCrashed = (data: { userId: number; username: string; placement: number }) => {
      if (data.userId !== userRef.current?.id) {
        addToast(`${data.username} #${data.placement}`, 'info');
      }
    };
    const onRaceFinished = async (payload: { standings: StandingEntry[]; rewardsByUser?: Record<number, RunResult> }) => {
      setMpStandings(payload.standings);
      const uid = userRef.current?.id;
      if (uid && payload.rewardsByUser?.[uid]) {
        setRunResult(payload.rewardsByUser[uid]);
      }
      try {
        const me = await api.me();
        setUser(me.user);
        refreshChallenges();
      } catch {
        // ignore
      }
    };
    const onRematch = (room: RoomState) => {
      setCurrentRoom(room);
      setInGame(false);
      setIsMpRun(false);
      setGameOver(false);
      setMpStandings(null);
      setRunResult(null);
      setNameTags([]);
      engineRef.current?.clearRivals();
      engineRef.current?.setMode('lobby');
      setActiveModal('multiplayer');
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('rooms:list', onRoomsList);
    socket.on('room:state', onRoomState);
    socket.on('room:reconnected', onRoomReconnected);
    socket.on('room:chat', onRoomChat);
    socket.on('race:countdown', onCountdown);
    socket.on('race:start', onRaceStart);
    socket.on('race:playerUpdate', onPlayerUpdate);
    socket.on('race:playerCrashed', onPlayerCrashed);
    socket.on('race:finished', onRaceFinished);
    socket.on('room:rematch', onRematch);

    if (socket.connected) setSocketConnected(true);

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('rooms:list', onRoomsList);
      socket.off('room:state', onRoomState);
      socket.off('room:reconnected', onRoomReconnected);
      socket.off('room:chat', onRoomChat);
      socket.off('race:countdown', onCountdown);
      socket.off('race:start', onRaceStart);
      socket.off('race:playerUpdate', onPlayerUpdate);
      socket.off('race:playerCrashed', onPlayerCrashed);
      socket.off('race:finished', onRaceFinished);
      socket.off('room:rematch', onRematch);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, refreshChallenges]);

  // Keyboard & touch swipe controls during active run
  useEffect(() => {
    if (!inGame) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        engineRef.current?.triggerJump();
      } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        e.preventDefault();
        engineRef.current?.setDucking(true);
      } else if (e.code === 'Escape' && !isMpRun && !gameOver) {
        setPaused((p) => {
          engineRef.current?.setPaused(!p);
          return !p;
        });
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        engineRef.current?.setDucking(false);
      }
    };

    let touchStartY = 0;
    const onTouchStart = (e: TouchEvent) => {
      if ((e.target as HTMLElement).closest('button')) return;
      touchStartY = e.touches[0].clientY;
    };
    const onTouchMove = (e: TouchEvent) => {
      if ((e.target as HTMLElement).closest('button')) return;
      const dy = e.touches[0].clientY - touchStartY;
      if (dy < -26) {
        engineRef.current?.triggerJump();
        touchStartY = e.touches[0].clientY;
      } else if (dy > 26) {
        engineRef.current?.setDucking(true);
      }
    };
    const onTouchEnd = () => {
      engineRef.current?.setDucking(false);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('touchend', onTouchEnd);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
    };
  }, [inGame, isMpRun, gameOver]);

  // Actions
  const handleStartSolo = async () => {
    sfx.click();
    try {
      const run = await api.startRun({ mode: 'solo' });
      activeRunTokenRef.current = run.runToken;
      setActiveModal(null);
      setRunResult(null);
      setMpStandings(null);
      setGameOver(false);
      setPaused(false);
      setIsMpRun(false);
      setInGame(true);
      setHud(DEFAULT_HUD);
      setNameTags([]);
      engineRef.current?.startRun(run.seed, []);
    } catch (err: any) {
      addToast(err.message || 'Oyun başlatılamadı', 'error');
    }
  };

  const handleExitToLobby = () => {
    sfx.click();
    if (isMpRun && currentRoom) {
      getSocket()?.emit('room:leave');
      setCurrentRoom(null);
    }
    setInGame(false);
    setIsMpRun(false);
    setPaused(false);
    setGameOver(false);
    setCountdown(null);
    setMpStandings(null);
    setNameTags([]);
    engineRef.current?.clearRivals();
    engineRef.current?.setMode('lobby');
  };

  const handleBuyItem = async (item: CatalogItem) => {
    try {
      const res = await api.buyItem(item.id);
      setUser(res.user);
      addToast(
        lang === 'tr' ? `✅ ${item.name_tr} satın alındı!` : `✅ Purchased ${item.name_en}!`,
        'success'
      );
    } catch (err: any) {
      addToast(err.message || 'Satın alma başarısız', 'error');
      throw err;
    }
  };

  const handleSaveLoadout = async (next: UserLoadout) => {
    try {
      const res = await api.saveLoadout(next);
      setUser(res.user);
      setDraftLoadout(res.user.loadout);
      getSocket()?.emit('room:refreshLoadout');
      addToast(t(lang, 'lookSaved'), 'success');
    } catch (err: any) {
      addToast(err.message || 'Kaydedilemedi', 'error');
    }
  };

  const handleQuickEquip = async (item: CatalogItem) => {
    if (!user) return;
    const slotMap: Record<string, keyof UserLoadout> = {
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
    const slot = slotMap[item.category];
    const next: UserLoadout = { ...user.loadout };
    if (item.category === 'species') {
      next.species_id = item.id;
    } else {
      (next as any)[slot] = next[slot] === item.id ? null : item.id;
    }
    if (item.category === 'color') {
      next.custom_primary = null;
      next.custom_belly = null;
      next.custom_accent = null;
    }
    await handleSaveLoadout(next);
  };

  const handleClaimDaily = async (missionId: string) => {
    try {
      const res = await api.claimDailyMission(missionId);
      setUser(res.user);
      sfx.coinMilestone();
      addToast(`🪙 +${res.coinsEarned} COIN`, 'success');
      refreshChallenges();
    } catch (err: any) {
      addToast(err.message || 'Ödül alınamadı', 'error');
    }
  };

  const handleToggleLang = () => {
    const nextLang: Language = lang === 'tr' ? 'en' : 'tr';
    setSettings((s) => ({ ...s, language: nextLang }));
    if (user) {
      api.updateProfile({ language: nextLang }).catch(() => {});
    }
  };

  const handleLogout = () => {
    saveToken(null);
    disconnectSocket();
    setUser(null);
    setChallenges(null);
    setActiveModal(null);
    setCurrentRoom(null);
    setInGame(false);
    addToast(lang === 'tr' ? 'Çıkış yapıldı.' : 'Logged out.', 'info');
  };

  // Badge counts for claimable rewards
  const claimableCount =
    (challenges?.weekly.completed && !challenges.weekly.rewardClaimed ? 1 : 0) +
    (challenges?.daily.missions.filter((m) => m.done && !m.claimed).length || 0);

  return (
    <div className="app-root">
      {/* Live 3D World Canvas */}
      <div ref={canvasHostRef} className="canvas-layer" />

      {/* UI Layer */}
      <div className="ui-layer">
        {!booting && !user && (
          <AuthModal
            lang={lang}
            onChangeLang={(next) => setSettings((s) => ({ ...s, language: next }))}
            onSuccess={(profile) => {
              setUser(profile);
              setDraftLoadout(profile.loadout);
              addToast(`${t(lang, 'welcome')}, ${profile.username}!`, 'success');
            }}
          />
        )}

        {user && !inGame && (
          <>
            <TopBar
              user={user}
              lang={lang}
              onToggleLang={handleToggleLang}
              onOpenSettings={() => {
                sfx.click();
                setActiveModal('settings');
              }}
            />

            {/* Main 3D Game Lobby */}
            <div className="lobby-shell">
              {/* Left 8-button navigation stack */}
              <div className="lobby-side-left">
                <div className="lobby-menu-stack">
                  <div className="lobby-menu-grid">
                    <button
                      type="button"
                      className="game-btn btn-violet menu-tile"
                      onClick={() => {
                        sfx.click();
                        setDraftLoadout(user.loadout);
                        setActiveModal('customize');
                      }}
                    >
                      <Palette size={24} />
                      <span>{t(lang, 'customize')}</span>
                    </button>
                    <button
                      type="button"
                      className="game-btn btn-gold menu-tile"
                      onClick={() => {
                        sfx.click();
                        setActiveModal('shop');
                      }}
                    >
                      <ShoppingBag size={24} />
                      <span>{t(lang, 'shop')}</span>
                    </button>
                    <button
                      type="button"
                      className="game-btn btn-coral menu-tile"
                      onClick={() => {
                        sfx.click();
                        refreshChallenges();
                        setActiveModal('challenge');
                      }}
                    >
                      {claimableCount > 0 && <span className="menu-badge">{claimableCount}</span>}
                      <Gift size={24} />
                      <span>{t(lang, 'challenge')}</span>
                    </button>
                    <button
                      type="button"
                      className="game-btn btn-mp menu-tile"
                      onClick={() => {
                        sfx.click();
                        setActiveModal('inventory');
                      }}
                    >
                      <Backpack size={24} />
                      <span>{t(lang, 'inventory')}</span>
                    </button>
                    <button
                      type="button"
                      className="game-btn btn-rose menu-tile"
                      onClick={() => {
                        sfx.click();
                        setActiveModal('leaderboard');
                      }}
                    >
                      <Trophy size={24} />
                      <span>{t(lang, 'leaderboard')}</span>
                    </button>
                    <button
                      type="button"
                      className="game-btn btn-slate menu-tile"
                      onClick={() => {
                        sfx.click();
                        setActiveModal('settings');
                      }}
                    >
                      <Settings size={24} />
                      <span>{t(lang, 'settings')}</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Center hero title over live 3D dino + primary PLAY & MULTIPLAYER CTAs */}
              <div className="lobby-center">
                <div className="lobby-brand">
                  <h1 className="lobby-title">DINO DINO</h1>
                  <div className="lobby-tagline">{t(lang, 'tagline')}</div>
                </div>

                <div className="lobby-center-bottom">
                  <div className="lobby-cta-row">
                    <button type="button" className="game-btn btn-play cta-big" onClick={handleStartSolo}>
                      <Play size={26} fill="currentColor" /> {t(lang, 'play')}
                    </button>
                    <button
                      type="button"
                      className="game-btn btn-mp cta-big"
                      onClick={() => {
                        sfx.click();
                        getSocket()?.emit('rooms:get');
                        setActiveModal('multiplayer');
                      }}
                    >
                      <Users size={26} /> {t(lang, 'multiplayer')}
                    </button>
                  </div>
                </div>
              </div>

              {/* Right Daily & Weekly Quest Card */}
              <div className="lobby-side-right" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 12 }}>
                <div className="quest-card">
                  <h4 className="quest-card-title">
                    <Sparkles size={16} /> {t(lang, 'weeklyQuest')}
                  </h4>
                  {challenges ? (
                    <>
                      <div style={{ fontFamily: 'var(--font-display)', fontSize: 16 }}>
                        {lang === 'tr' ? challenges.weekly.title_tr : challenges.weekly.title_en}
                      </div>
                      {challenges.weekly.tasks.slice(0, 3).map((task) => (
                        <div key={task.id} className="mini-task">
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}>
                            <span style={{ opacity: task.done ? 0.85 : 1 }}>
                              {task.done ? '✅ ' : ''}
                              {lang === 'tr' ? task.label_tr : task.label_en}
                            </span>
                            <span style={{ color: '#fde047' }}>
                              {task.progress}/{task.target}
                            </span>
                          </div>
                          <div className="progress-bar">
                            <div
                              className={`progress-fill ${task.done ? 'done' : ''}`}
                              style={{ width: `${Math.min(100, Math.round((task.progress / task.target) * 100))}%` }}
                            />
                          </div>
                        </div>
                      ))}
                      {challenges.weekly.completed && !challenges.weekly.rewardClaimed && (
                        <button
                          type="button"
                          className="game-btn btn-gold"
                          style={{ padding: '9px', fontSize: 13 }}
                          onClick={() => setShowBoxModal(true)}
                        >
                          <Gift size={16} /> {t(lang, 'openBox')}
                        </button>
                      )}
                    </>
                  ) : (
                    <div style={{ fontSize: 12, color: '#94a3b8' }}>...</div>
                  )}
                </div>

                <div className="quest-card">
                  <h4 className="quest-card-title" style={{ color: '#86efac' }}>
                    <CalendarCheck size={16} /> {t(lang, 'dailyQuests')}
                  </h4>
                  {challenges?.daily.missions.map((m) => (
                    <div key={m.id} className="mini-task" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                      <span style={{ fontWeight: 700, fontSize: 11 }}>
                        {m.claimed ? '✅ ' : ''}
                        {lang === 'tr' ? m.label_tr : m.label_en}
                      </span>
                      {m.done && !m.claimed ? (
                        <button
                          type="button"
                          className="game-btn btn-gold"
                          style={{ padding: '3px 8px', fontSize: 10 }}
                          onClick={() => handleClaimDaily(m.id)}
                        >
                          +{m.coins}
                        </button>
                      ) : (
                        <span style={{ fontSize: 11, color: '#94a3b8', fontWeight: 800 }}>
                          {m.progress}/{m.target}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </>
        )}

        {/* Active Gameplay HUD */}
        {user && inGame && (
          <RaceHUD
            lang={lang}
            hud={hud}
            isMultiplayer={isMpRun}
            alivePlayersCount={currentRoom ? currentRoom.players.filter((p) => p.alive).length : 1}
            totalPlayersCount={currentRoom ? currentRoom.players.length : 1}
            countdown={countdown}
            milestonePopup={milestonePopup}
            nameTags={nameTags}
            paused={paused}
            gameOver={gameOver}
            verifying={verifying}
            runResult={runResult}
            mpStandings={mpStandings}
            isRoomHost={currentRoom?.hostId === user.id}
            onJump={() => engineRef.current?.triggerJump()}
            onDuckStart={() => engineRef.current?.setDucking(true)}
            onDuckEnd={() => engineRef.current?.setDucking(false)}
            onTogglePause={() =>
              setPaused((p) => {
                engineRef.current?.setPaused(!p);
                return !p;
              })
            }
            onPlayAgain={handleStartSolo}
            onRematch={() => getSocket()?.emit('room:rematch')}
            onExitToLobby={handleExitToLobby}
          />
        )}

        {/* Feature Modals */}
        {user && !inGame && activeModal === 'customize' && draftLoadout && (
          <CustomizeView
            lang={lang}
            user={user}
            items={catalog}
            rarities={rarities}
            draftLoadout={draftLoadout}
            onChangeDraft={setDraftLoadout}
            onSave={handleSaveLoadout}
            onClose={() => {
              setDraftLoadout(user.loadout);
              setActiveModal(null);
            }}
          />
        )}

        {user && !inGame && activeModal === 'shop' && (
          <ShopView
            lang={lang}
            user={user}
            items={catalog}
            rarities={rarities}
            onBuy={handleBuyItem}
            onClose={() => setActiveModal(null)}
          />
        )}

        {user && !inGame && activeModal === 'inventory' && (
          <InventoryView
            lang={lang}
            user={user}
            items={catalog}
            rarities={rarities}
            onQuickEquip={handleQuickEquip}
            onClose={() => setActiveModal(null)}
          />
        )}

        {user && !inGame && activeModal === 'challenge' && (
          <ChallengeView
            lang={lang}
            data={challenges}
            rarities={rarities}
            onOpenRewardBox={() => setShowBoxModal(true)}
            onClaimDaily={handleClaimDaily}
            onClose={() => setActiveModal(null)}
          />
        )}

        {user && !inGame && activeModal === 'multiplayer' && (
          <MultiplayerView
            lang={lang}
            user={user}
            socketConnected={socketConnected}
            publicRooms={publicRooms}
            currentRoom={currentRoom}
            chatMessages={chatMessages}
            onRefreshRooms={() => getSocket()?.emit('rooms:get')}
            onCreateRoom={(payload) => {
              setChatMessages([]);
              getSocket()?.emit('room:create', payload, (res: any) => {
                if (!res?.ok) addToast(res?.error || 'Oda kurulamadı', 'error');
              });
            }}
            onJoinRoom={(code) => {
              setChatMessages([]);
              getSocket()?.emit('room:join', { code }, (res: any) => {
                if (!res?.ok) addToast(res?.error || 'Odaya katılınamadı', 'error');
              });
            }}
            onLeaveRoom={() => {
              getSocket()?.emit('room:leave', () => {
                setCurrentRoom(null);
                setChatMessages([]);
              });
            }}
            onToggleReady={(ready) => getSocket()?.emit('room:ready', { ready })}
            onStartRace={() => {
              getSocket()?.emit('room:start', (res: any) => {
                if (!res?.ok) addToast(res?.error || 'Başlatılamadı', 'error');
              });
            }}
            onSendChat={(message) => getSocket()?.emit('room:chat', { message })}
            onCopyCode={(code) => {
              navigator.clipboard?.writeText(code).catch(() => {});
              addToast(t(lang, 'codeCopied'), 'success');
            }}
            onClose={() => setActiveModal(null)}
          />
        )}

        {user && !inGame && activeModal === 'leaderboard' && (
          <LeaderboardView lang={lang} currentUserId={user.id} onClose={() => setActiveModal(null)} />
        )}

        {user && !inGame && activeModal === 'settings' && (
          <SettingsView
            lang={lang}
            user={user}
            settings={settings}
            onUpdateSettings={(next) => {
              setSettings(next);
              if (next.language !== lang) {
                api.updateProfile({ language: next.language }).catch(() => {});
              }
            }}
            onLogout={handleLogout}
            onClose={() => setActiveModal(null)}
          />
        )}

        {showBoxModal && user && (
          <RewardBoxModal
            lang={lang}
            rarities={rarities}
            onRequestOpen={async () => {
              const res = await api.claimWeeklyBox();
              setUser(res.user);
              refreshChallenges();
              return res;
            }}
            onClose={() => setShowBoxModal(false)}
          />
        )}

        <ToastList toasts={toasts} />
      </div>
    </div>
  );
}
