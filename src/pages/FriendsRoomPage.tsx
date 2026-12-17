import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Users,
  Copy,
  Check,
  Play,
  Crown,
  Timer,
  CheckCircle2,
  XCircle,
  ArrowRight,
  RotateCcw,
  LogOut,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { useToast } from '../contexts/ToastContext';
import { saveFriendsMatchResult } from '../services/gameService';
import { CATEGORY_PRESETS, sanitizeImageUrl, TROPHY_EMBLEM_URL } from '../lib/constants';
import { playTone } from '../lib/audio';
import { Avatar } from '../components/ui/Avatar';
import type { LiveRoomState } from '../types/game';

const LETTERS = ['A', 'B', 'C', 'D'];

export function FriendsRoomPage() {
  const { roomCode: urlCode } = useParams<{ roomCode?: string }>();
  const navigate = useNavigate();
  const { firebaseUser, profile, guestName, guestAvatar, refreshProfile } = useAuth();
  const { settings } = useTheme();
  const { showToast } = useToast();

  const [wsConnected, setWsConnected] = useState(false);
  const [clientId, setClientId] = useState('');
  const [room, setRoom] = useState<LiveRoomState | null>(null);
  const [joinCode, setJoinCode] = useState((urlCode || '').toUpperCase());
  const [hostCategory, setHostCategory] = useState('overall');
  const [hostRounds, setHostRounds] = useState(10);
  const [hostSeconds, setHostSeconds] = useState(15);
  const [selectedChoice, setSelectedChoice] = useState<number | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [copied, setCopied] = useState(false);
  const [savedScore, setSavedScore] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const savedOnceRef = useRef<boolean>(false);

  const displayName = profile?.username || guestName || 'Player';
  const avatarUrl = profile?.avatarUrl || guestAvatar;
  const verifiedUid = firebaseUser?.emailVerified ? firebaseUser.uid : null;

  const liveAuthRef = useRef({
    verifiedUid,
    displayName,
    avatarUrl,
    soundEnabled: settings.soundEnabled,
    vibrationEnabled: settings.vibrationEnabled,
    refreshProfile,
  });
  liveAuthRef.current = {
    verifiedUid,
    displayName,
    avatarUrl,
    soundEnabled: settings.soundEnabled,
    vibrationEnabled: settings.vibrationEnabled,
    refreshProfile,
  };

  useEffect(() => {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${protocol}//${window.location.host}/ws/rooms`);
    wsRef.current = ws;

    ws.onopen = () => {
      setWsConnected(true);
    };

    ws.onclose = () => {
      setWsConnected(false);
    };

    ws.onmessage = async (event) => {
      try {
        const msg = JSON.parse(event.data);
        const current = liveAuthRef.current;

        if (msg.type === 'connected') {
          setClientId(msg.clientId);
          if (urlCode) {
            ws.send(
              JSON.stringify({
                type: 'room:join',
                code: urlCode.toUpperCase(),
                username: current.displayName,
                avatarUrl: current.avatarUrl,
                uid: current.verifiedUid,
              }),
            );
          }
          return;
        }
        if (msg.type === 'room:error') {
          showToast(msg.message || 'Room error.', 'error');
          return;
        }
        if (msg.room) {
          setRoom(msg.room);
        }
        if (msg.type === 'room:question') {
          setSelectedChoice(null);
          savedOnceRef.current = false;
          setSavedScore(false);
          playTone('click', current.soundEnabled, current.vibrationEnabled);
        } else if (msg.type === 'room:reveal') {
          playTone('correct', current.soundEnabled, current.vibrationEnabled);
        } else if (msg.type === 'room:finished') {
          playTone('finish', current.soundEnabled, current.vibrationEnabled);
          // Persist verified multiplayer result to Firestore
          if (
            msg.saveToken &&
            current.verifiedUid &&
            !savedOnceRef.current
          ) {
            savedOnceRef.current = true;
            const me = (msg.room.players || []).find(
              (p: { uid: string | null }) => p.uid === current.verifiedUid,
            );
            if (me) {
              try {
                await saveFriendsMatchResult({
                  roomCode: msg.room.code,
                  categoryId: msg.room.categoryId,
                  categoryName: msg.room.categoryName,
                  score: me.score,
                  correctCount: me.correctCount,
                  totalQuestions: msg.room.totalQuestions,
                  durationSec: msg.durationSec || 60,
                  saveToken: msg.saveToken,
                });
                setSavedScore(true);
                await current.refreshProfile();
                showToast('Multiplayer match saved to your stats & leaderboard!', 'success');
              } catch {
                // ignore save error silently if offline
              }
            }
          }
        }
      } catch {
        // ignore parse errors
      }
    };

    return () => {
      ws.close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Countdown tick for live QUESTION phase
  useEffect(() => {
    if (!room || room.phase !== 'QUESTION') return;
    const update = () => {
      const rem = Math.max(0, Math.ceil((room.questionEndsAt - Date.now()) / 1000));
      setSecondsLeft(rem);
    };
    update();
    const id = setInterval(update, 250);
    return () => clearInterval(id);
  }, [room]);

  const send = (payload: Record<string, unknown>) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(payload));
    } else {
      showToast('Connecting to live room server — try again in a moment.', 'info');
    }
  };

  const handleCreateRoom = () => {
    send({
      type: 'room:create',
      username: displayName,
      avatarUrl,
      uid: verifiedUid,
      categoryId: hostCategory,
      questionCount: hostRounds,
      secondsPerQuestion: hostSeconds,
    });
  };

  const handleJoinRoom = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = joinCode.trim().toUpperCase();
    if (clean.length < 4) {
      showToast('Enter a valid 6-character room code.', 'error');
      return;
    }
    send({
      type: 'room:join',
      code: clean,
      username: displayName,
      avatarUrl,
      uid: verifiedUid,
    });
  };

  const handleCopyCode = async () => {
    if (!room) return;
    try {
      await navigator.clipboard.writeText(room.code);
      setCopied(true);
      showToast(`Room code ${room.code} copied!`, 'success');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast(`Share code: ${room.code}`, 'info');
    }
  };

  const myPlayer = useMemo(() => room?.players.find((p) => p.clientId === clientId), [room, clientId]);
  const isHost = room?.hostClientId === clientId;

  // NOT IN ROOM — HOST OR JOIN SCREEN
  if (!room) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl sm:text-4xl font-bold text-[var(--qm-heading)]">Play with Friends</h1>
            <p className="text-sm text-[var(--qm-secondary)] mt-1">
              Host a live trivia room or join a friend’s match with a 6-character code.
            </p>
          </div>
          <div className="inline-flex items-center gap-1.5 text-xs font-mono font-bold text-[var(--qm-muted)]">
            {wsConnected ? <Wifi className="w-4 h-4 text-[#34D399]" /> : <WifiOff className="w-4 h-4 text-[#FB7185]" />}
            <span>{wsConnected ? 'Live' : 'Connecting'}</span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Host a Room */}
          <div className="qm-card p-6 space-y-5">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-[#20BF78] text-[#07140F] border-2 border-[var(--qm-border)] flex items-center justify-center">
                <Users className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display text-2xl font-bold text-[var(--qm-heading)]">Host a Match</h2>
                <p className="text-xs text-[var(--qm-secondary)]">Pick your rules and share the room code.</p>
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-[var(--qm-muted)] mb-1.5" htmlFor="host-cat">
                  Category
                </label>
                <select
                  id="host-cat"
                  value={hostCategory}
                  onChange={(e) => setHostCategory(e.target.value)}
                  className="w-full min-h-[46px] px-3.5 rounded-xl bg-[var(--qm-surface-alt)] border-2 border-[var(--qm-border-subtle)] text-sm font-semibold"
                >
                  <option value="overall">All Categories Mix</option>
                  {CATEGORY_PRESETS.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[var(--qm-muted)] mb-1.5" htmlFor="host-rounds">
                    Questions
                  </label>
                  <select
                    id="host-rounds"
                    value={hostRounds}
                    onChange={(e) => setHostRounds(Number(e.target.value))}
                    className="w-full min-h-[46px] px-3.5 rounded-xl bg-[var(--qm-surface-alt)] border-2 border-[var(--qm-border-subtle)] text-sm font-semibold"
                  >
                    <option value={5}>5 Questions</option>
                    <option value={10}>10 Questions</option>
                    <option value={15}>15 Questions</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[var(--qm-muted)] mb-1.5" htmlFor="host-secs">
                    Timer per Q
                  </label>
                  <select
                    id="host-secs"
                    value={hostSeconds}
                    onChange={(e) => setHostSeconds(Number(e.target.value))}
                    className="w-full min-h-[46px] px-3.5 rounded-xl bg-[var(--qm-surface-alt)] border-2 border-[var(--qm-border-subtle)] text-sm font-semibold"
                  >
                    <option value={10}>10 Seconds</option>
                    <option value={15}>15 Seconds</option>
                    <option value={20}>20 Seconds</option>
                  </select>
                </div>
              </div>

              <button
                type="button"
                disabled={!wsConnected}
                onClick={handleCreateRoom}
                className="qm-btn-tactile w-full min-h-[48px] px-5 py-3 rounded-2xl bg-[#20BF78] text-[#07140F] font-bold text-sm inline-flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <Play className="w-4 h-4 fill-current" />
                Create Live Room
              </button>
            </div>
          </div>

          {/* Join a Room */}
          <form onSubmit={handleJoinRoom} className="qm-card p-6 flex flex-col justify-between gap-5">
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-[#FFE681] text-[#17150A] border-2 border-[var(--qm-border)] flex items-center justify-center">
                  <ArrowRight className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-display text-2xl font-bold text-[var(--qm-heading)]">Join with Code</h2>
                  <p className="text-xs text-[var(--qm-secondary)]">Enter the 6-character code from your friend.</p>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[var(--qm-muted)] mb-1.5" htmlFor="join-code">
                  Room Code
                </label>
                <input
                  id="join-code"
                  type="text"
                  maxLength={8}
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                  placeholder="e.g. QM7K2P"
                  className="w-full min-h-[54px] px-4 rounded-2xl bg-[var(--qm-surface-alt)] text-[var(--qm-heading)] border-2 border-[var(--qm-border-subtle)] focus:border-[var(--qm-primary)] focus:outline-none font-mono text-2xl font-bold tracking-[0.25em] text-center uppercase"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={!wsConnected || joinCode.trim().length < 4}
              className="qm-btn-tactile w-full min-h-[48px] px-5 py-3 rounded-2xl bg-[#FFE681] text-[#17150A] font-bold text-sm inline-flex items-center justify-center gap-2 disabled:opacity-50"
            >
              Join Match Lobby
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>
    );
  }

  // LOBBY PHASE
  if (room.phase === 'LOBBY') {
    return (
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="qm-card p-6 sm:p-7 bg-[#20BF78] text-[#07140F] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#102D20]">Room Code</p>
            <p className="font-mono text-4xl sm:text-5xl font-bold tracking-[0.18em] mt-1 text-[#07140F]">{room.code}</p>
            <p className="text-xs font-bold mt-1.5 text-[#102D20]">
              {room.categoryName} · {room.questionCount} questions · {room.secondsPerQuestion}s each
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleCopyCode}
              className="qm-btn-tactile min-h-[44px] px-4 py-2.5 rounded-xl bg-[#07140F] text-[#FFFFFF] border-[#07140F] font-bold text-sm inline-flex items-center gap-2"
            >
              {copied ? <Check className="w-4 h-4 text-[#20BF78]" /> : <Copy className="w-4 h-4" />}
              {copied ? 'Copied' : 'Copy Code'}
            </button>
            <button
              type="button"
              onClick={() => navigate('/')}
              className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#102D20] text-[#FFFFFF] hover:bg-[#07140F] font-bold text-sm inline-flex items-center gap-1.5"
            >
              <LogOut className="w-4 h-4" />
              Leave
            </button>
          </div>
        </div>

        <div className="qm-card p-6 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-2xl font-bold text-[var(--qm-heading)]">
              Players in Lobby ({room.players.length})
            </h2>
            <span className="text-xs text-[var(--qm-muted)] font-semibold">Share the code to invite friends</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {room.players.map((p) => (
              <div
                key={p.clientId}
                className="p-3.5 rounded-2xl bg-[var(--qm-surface-alt)] border-2 border-[var(--qm-border-subtle)] flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar src={p.avatarUrl} name={p.username} size="sm" />
                  <div className="min-w-0">
                    <p className="font-bold text-sm text-[var(--qm-heading)] truncate flex items-center gap-1.5">
                      {p.username}
                      {p.isHost && <Crown className="w-3.5 h-3.5 text-[#FFE681] shrink-0" />}
                    </p>
                    <p className="text-xs text-[var(--qm-muted)]">
                      {p.clientId === clientId ? 'You' : p.isHost ? 'Room Host' : 'Challenger'}
                    </p>
                  </div>
                </div>
                <span className={`text-xs font-bold ${p.ready ? 'text-[#34D399]' : 'text-[var(--qm-muted)]'}`}>
                  {p.ready ? 'Ready' : 'Waiting'}
                </span>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
            {!isHost && (
              <button
                type="button"
                onClick={() => send({ type: 'room:ready', ready: !myPlayer?.ready })}
                className="qm-btn-tactile min-h-[48px] px-6 py-3 rounded-2xl bg-[#FFE681] text-[#17150A] font-bold text-sm"
              >
                {myPlayer?.ready ? 'Cancel Ready' : "I'm Ready!"}
              </button>
            )}
            {isHost && (
              <button
                type="button"
                onClick={() => send({ type: 'room:start' })}
                className="qm-btn-tactile min-h-[48px] px-7 py-3 rounded-2xl bg-[var(--qm-primary)] text-[var(--qm-primary-ink)] font-bold text-sm inline-flex items-center gap-2"
              >
                <Play className="w-4 h-4 fill-current" />
                Start Live Match
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // FINAL PODIUM PHASE
  if (room.phase === 'PODIUM') {
    const top3 = room.players.slice(0, 3);
    return (
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="qm-card p-6 sm:p-8 text-center space-y-6">
          <div className="w-16 h-16 mx-auto rounded-2xl overflow-hidden border-2 border-[var(--qm-border)]">
            <img src={TROPHY_EMBLEM_URL} alt="Match Podium" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#20BF78]">
              Room {room.code} · {room.categoryName}
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold text-[var(--qm-heading)] mt-1">Match Podium</h1>
            {savedScore && (
              <p className="text-xs font-semibold text-[#34D399] mt-1">Your match score & XP were saved to QuizMaster!</p>
            )}
          </div>

          {/* Podium */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end pt-2">
            {top3.map((p, idx) => (
              <div
                key={p.clientId}
                className={`p-4 rounded-2xl border-2 space-y-2 ${
                  idx === 0
                    ? 'bg-[#FFE681] text-[#17150A] border-[var(--qm-border)] sm:order-2 sm:-translate-y-2'
                    : idx === 1
                      ? 'bg-[var(--qm-surface-alt)] text-[var(--qm-text)] border-[#60A5FA] sm:order-1'
                      : 'bg-[var(--qm-surface-alt)] text-[var(--qm-text)] border-[#FB923C] sm:order-3'
                }`}
              >
                <p
                  className={`font-mono text-xs font-extrabold uppercase ${
                    idx === 0 ? 'text-[#51451C]' : idx === 1 ? 'text-[#60A5FA]' : 'text-[#FB923C]'
                  }`}
                >
                  #{idx + 1} Place
                </p>
                <div className="flex justify-center">
                  <Avatar src={p.avatarUrl} name={p.username} size="md" />
                </div>
                <p
                  className={`font-display text-lg font-bold truncate ${
                    idx === 0 ? 'text-[#17150A]' : 'text-[var(--qm-heading)]'
                  }`}
                >
                  {p.username}
                </p>
                <p
                  className={`font-mono text-2xl font-bold tabular-nums ${
                    idx === 0 ? 'text-[#17150A]' : idx === 1 ? 'text-[#60A5FA]' : 'text-[#FB923C]'
                  }`}
                >
                  {p.score.toLocaleString()} pts
                </p>
                <p className={`text-xs font-bold ${idx === 0 ? 'text-[#51451C]' : 'text-[var(--qm-muted)]'}`}>
                  {p.correctCount}/{room.totalQuestions} correct
                </p>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap justify-center gap-3 pt-2">
            {isHost && (
              <button
                type="button"
                onClick={() => send({ type: 'room:restart' })}
                className="qm-btn-tactile min-h-[48px] px-6 py-3 rounded-2xl bg-[var(--qm-primary)] text-[var(--qm-primary-ink)] font-bold text-sm inline-flex items-center gap-2"
              >
                <RotateCcw className="w-4 h-4" />
                Play Rematch
              </button>
            )}
            <button
              type="button"
              onClick={() => navigate('/')}
              className="qm-btn-tactile min-h-[48px] px-6 py-3 rounded-2xl bg-[var(--qm-surface-alt)] text-[var(--qm-heading)] font-bold text-sm"
            >
              Return Home
            </button>
          </div>
        </div>
      </div>
    );
  }

  // QUESTION & REVEAL LIVE PHASE
  return (
    <div className="max-w-4xl mx-auto space-y-5">
      <div className="qm-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-display text-lg font-bold text-[var(--qm-heading)]">
            Room {room.code} · Question {room.currentIndex + 1} of {room.totalQuestions}
          </p>
          <p className="text-xs text-[var(--qm-muted)]">{room.categoryName}</p>
        </div>

        <div className="flex items-center gap-3">
          {room.phase === 'QUESTION' && (
            <div
              className={`px-3.5 py-1.5 rounded-xl border-2 font-mono font-bold text-sm tabular-nums inline-flex items-center gap-1.5 ${
                secondsLeft <= 5
                  ? 'bg-[#FB7185] text-[#1C040A] border-[var(--qm-border)]'
                  : 'bg-[#FFE681] text-[#17150A] border-[var(--qm-border)]'
              }`}
            >
              <Timer className="w-4 h-4" />
              <span>{secondsLeft}s</span>
            </div>
          )}
          <span className="text-xs font-mono font-bold text-[var(--qm-muted)]">
            {room.players.filter((p) => p.answeredThisRound).length}/{room.players.length} locked
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Question Card */}
        <div className="lg:col-span-8 qm-card p-5 sm:p-7 space-y-5">
          {room.question && (
            <>
              {sanitizeImageUrl(room.question.imageUrl) && (
                <div className="rounded-2xl overflow-hidden border-2 border-[var(--qm-border-subtle)] max-h-56 bg-black/20 flex items-center justify-center">
                  <img
                    src={sanitizeImageUrl(room.question.imageUrl)}
                    alt="Question clue"
                    referrerPolicy="no-referrer"
                    className="w-full max-h-56 object-cover"
                  />
                </div>
              )}

              <h2 className="font-display text-xl sm:text-2xl font-bold leading-snug text-[var(--qm-heading)]">
                {room.question.text}
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {room.question.options.map((opt, idx) => {
                  const isReveal = room.phase === 'REVEAL' && room.reveal;
                  const isCorrect = isReveal && room.reveal?.correctIndex === idx;
                  const isChosen = selectedChoice === idx;
                  const isWrongChosen = isReveal && isChosen && !isCorrect;

                  let style = 'bg-[var(--qm-surface-alt)] text-[var(--qm-text)] border-[var(--qm-border-subtle)] hover:border-[var(--qm-border)]';
                  let chip = 'bg-[var(--qm-surface)] text-[var(--qm-heading)] border border-[var(--qm-border-subtle)]';
                  if (isCorrect) {
                    style = 'bg-[#20BF78] text-[#07140F] border-[var(--qm-border)]';
                    chip = 'bg-[#07140F] text-[#FFFFFF]';
                  } else if (isWrongChosen) {
                    style = 'bg-[#FB7185] text-[#1C040A] border-[var(--qm-border)]';
                    chip = 'bg-[#1C040A] text-[#FFFFFF]';
                  } else if (isChosen) {
                    style = 'bg-[#FFE681] text-[#17150A] border-[var(--qm-border)]';
                    chip = 'bg-[#17150A] text-[#FFE681]';
                  }

                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={selectedChoice !== null || room.phase !== 'QUESTION'}
                      onClick={() => {
                        setSelectedChoice(idx);
                        playTone('click', settings.soundEnabled, settings.vibrationEnabled);
                        send({ type: 'room:answer', questionIndex: room.currentIndex, selectedIndex: idx });
                      }}
                      className={`min-h-[56px] p-4 rounded-2xl border-2 text-left font-semibold text-sm flex items-center gap-3 transition-all ${style}`}
                    >
                      <span className={`w-7 h-7 rounded-lg flex items-center justify-center font-mono font-bold text-xs shrink-0 ${chip}`}>
                        {LETTERS[idx]}
                      </span>
                      <span className="flex-1">{opt}</span>
                      {isCorrect && <CheckCircle2 className="w-5 h-5 shrink-0" />}
                      {isWrongChosen && <XCircle className="w-5 h-5 shrink-0" />}
                    </button>
                  );
                })}
              </div>

              {room.phase === 'REVEAL' && room.reveal && (
                <div className="p-4 rounded-2xl bg-[var(--qm-surface-alt)] border-2 border-[var(--qm-border)] space-y-2">
                  <p className="text-sm font-bold text-[var(--qm-heading)]">
                    Correct Answer: {room.question.options[room.reveal.correctIndex]}
                  </p>
                  <p className="text-xs sm:text-sm text-[var(--qm-text)]">{room.reveal.explanation}</p>
                  {isHost && (
                    <button
                      type="button"
                      onClick={() => send({ type: 'room:next' })}
                      className="qm-btn-tactile mt-2 px-4 py-2 rounded-xl bg-[var(--qm-primary)] text-[var(--qm-primary-ink)] font-bold text-xs inline-flex items-center gap-1.5"
                    >
                      Next Question Now
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        {/* Live Scoreboard Sidebar */}
        <div className="lg:col-span-4 qm-card p-5 space-y-3">
          <h3 className="font-display text-lg font-bold text-[var(--qm-heading)]">Live Standings</h3>
          <div className="space-y-2.5">
            {room.players.map((p, idx) => (
              <div
                key={p.clientId}
                className={`p-3 rounded-xl border flex items-center justify-between gap-2.5 ${
                  p.clientId === clientId
                    ? 'bg-[var(--qm-surface-alt)] border-[#20BF78]'
                    : 'bg-[var(--qm-surface-alt)] border-[var(--qm-border-subtle)]'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="font-mono text-xs font-bold w-5 text-[var(--qm-muted)]">#{idx + 1}</span>
                  <Avatar src={p.avatarUrl} name={p.username} size="xs" />
                  <span className="text-sm font-bold text-[var(--qm-heading)] truncate">{p.username}</span>
                </div>
                <div className="text-right font-mono tabular-nums shrink-0">
                  <p className="text-sm font-bold text-[var(--qm-text)]">{p.score.toLocaleString()}</p>
                  {room.phase === 'REVEAL' && p.lastDelta > 0 && (
                    <p className="text-[11px] font-bold text-[#34D399]">+{p.lastDelta}</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
