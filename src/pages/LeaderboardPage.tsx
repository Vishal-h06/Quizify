import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Trophy, Crown, Users, Play, UserPlus } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { fetchActiveCategories, fetchLeaderboard, type AggregatedRankRow } from '../services/gameService';
import { CATEGORY_PRESETS } from '../lib/constants';
import { Avatar } from '../components/ui/Avatar';
import type { CategoryDoc } from '../types/game';

type TimeframeTab = 'all' | 'week' | 'today' | 'friends';

export function LeaderboardPage() {
  const { firebaseUser, profile, isGuest } = useAuth();
  const navigate = useNavigate();

  const [timeframe, setTimeframe] = useState<TimeframeTab>('all');
  const [categoryId, setCategoryId] = useState<string>('overall');
  const [categories, setCategories] = useState<CategoryDoc[]>([]);
  const [rows, setRows] = useState<AggregatedRankRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchActiveCategories()
      .then(setCategories)
      .catch(() => {});
  }, []);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!firebaseUser) {
        setRows([]);
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const data = await fetchLeaderboard({
          timeframe,
          categoryId,
          friendUids: profile?.friends || [],
          currentUid: firebaseUser.uid,
        });
        if (active) setRows(data);
      } catch (err) {
        console.error('Leaderboard load error:', err);
        if (active) setRows([]);
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [firebaseUser, profile?.friends, timeframe, categoryId]);

  const filterCategories = useMemo(() => {
    const base =
      categories.length > 0
        ? categories.map((c) => ({ id: c.id, name: c.name }))
        : CATEGORY_PRESETS.map((c) => ({ id: c.id, name: c.name }));
    return [{ id: 'overall', name: 'Overall' }, ...base];
  }, [categories]);

  const top3 = rows.slice(0, 3);
  const rest = rows.slice(3);
  const myRankIdx = rows.findIndex((r) => r.uid === firebaseUser?.uid);

  const podiumSlots = [
    {
      rank: 2,
      row: top3[1],
      cardClass: 'bg-[var(--qm-surface)] border-[#60A5FA] text-[var(--qm-text)]',
      rankClass: 'text-[#60A5FA]',
      nameClass: 'text-[var(--qm-heading)]',
      scoreClass: 'text-[#60A5FA]',
      subClass: 'text-[var(--qm-muted)]',
      height: 'sm:min-h-[188px]',
      order: 'order-2 sm:order-1',
    },
    {
      rank: 1,
      row: top3[0],
      cardClass: 'bg-[#FFE681] border-[var(--qm-border)] text-[#17150A]',
      rankClass: 'text-[#51451C]',
      nameClass: 'text-[#17150A]',
      scoreClass: 'text-[#17150A]',
      subClass: 'text-[#51451C]',
      height: 'sm:min-h-[224px]',
      order: 'order-1 sm:order-2',
    },
    {
      rank: 3,
      row: top3[2],
      cardClass: 'bg-[var(--qm-surface)] border-[#FB923C] text-[var(--qm-text)]',
      rankClass: 'text-[#FB923C]',
      nameClass: 'text-[var(--qm-heading)]',
      scoreClass: 'text-[#FB923C]',
      subClass: 'text-[var(--qm-muted)]',
      height: 'sm:min-h-[172px]',
      order: 'order-3 sm:order-3',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[var(--qm-heading)]">Leaderboard</h1>
          <p className="text-sm text-[var(--qm-secondary)] mt-0.5">
            Live rankings computed from verified QuizMaster matches.
          </p>
        </div>
        {myRankIdx >= 0 && (
          <div className="px-4 py-2 rounded-2xl bg-[var(--qm-surface)] border-2 border-[#20BF78] text-[var(--qm-heading)] font-mono text-xs sm:text-sm font-bold tabular-nums">
            Your Rank: #{myRankIdx + 1} · {rows[myRankIdx].points.toLocaleString()} pts
          </div>
        )}
      </div>

      {/* TIMEFRAME TABS: ALL TIME | THIS WEEK | TODAY | FRIENDS */}
      <div className="grid grid-cols-4 gap-1.5 p-1.5 rounded-2xl bg-[var(--qm-surface)] border-2 border-[var(--qm-border-subtle)] max-w-xl">
        {(
          [
            { id: 'all', label: 'All Time' },
            { id: 'week', label: 'This Week' },
            { id: 'today', label: 'Today' },
            { id: 'friends', label: 'Friends' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTimeframe(t.id)}
            className={`min-h-[42px] px-2.5 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all whitespace-nowrap ${
              timeframe === t.id
                ? 'bg-[var(--qm-primary)] text-[var(--qm-primary-ink)] border border-[var(--qm-border)]'
                : 'text-[var(--qm-text)] hover:text-[var(--qm-heading)]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* SWIPEABLE CATEGORY FILTER BAR */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 -mx-1 px-1">
        {filterCategories.map((c) => {
          const active = categoryId === c.id;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => setCategoryId(c.id)}
              className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 border-2 transition-all ${
                active
                  ? 'bg-[#FFE681] text-[#17150A] border-[var(--qm-border)] shadow-[0_3px_0_var(--qm-shadow)]'
                  : 'bg-[var(--qm-surface)] text-[var(--qm-text)] border-[var(--qm-border-subtle)] hover:text-[var(--qm-heading)]'
              }`}
            >
              {c.name}
            </button>
          );
        })}
      </div>

      {/* CONTENT */}
      {isGuest ? (
        <div className="qm-card p-8 text-center space-y-4 max-w-lg mx-auto">
          <Trophy className="w-12 h-12 mx-auto text-[#FFE681]" />
          <h2 className="font-display text-2xl font-bold text-[var(--qm-heading)]">Sign in to view live rankings</h2>
          <p className="text-sm text-[var(--qm-secondary)]">
            Create a free account or sign in with Google to compare your verified scores against friends and global players.
          </p>
          <button
            type="button"
            onClick={() => navigate('/signup')}
            className="qm-btn-tactile px-6 py-3 rounded-2xl bg-[var(--qm-primary)] text-[var(--qm-primary-ink)] font-bold text-sm"
          >
            Sign Up / Sign In
          </button>
        </div>
      ) : loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-48 rounded-3xl bg-[var(--qm-surface)] animate-pulse" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <div className="qm-card p-8 text-center space-y-4 max-w-lg mx-auto">
          {timeframe === 'friends' ? (
            <Users className="w-12 h-12 mx-auto text-[#20BF78]" />
          ) : (
            <Trophy className="w-12 h-12 mx-auto text-[#FFE681]" />
          )}
          <h2 className="font-display text-2xl font-bold text-[var(--qm-heading)]">No scores recorded here yet</h2>
          <p className="text-sm text-[var(--qm-secondary)]">
            {timeframe === 'friends'
              ? 'Add friends using their QuizMaster friend code in Settings or play a match to claim #1 among friends!'
              : 'Be the first player on the podium for this filter by finishing a trivia game!'}
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="qm-btn-tactile px-5 py-2.5 rounded-xl bg-[var(--qm-primary)] text-[var(--qm-primary-ink)] font-bold text-sm inline-flex items-center gap-2"
            >
              <Play className="w-4 h-4 fill-current" />
              Play Now
            </button>
            {timeframe === 'friends' && (
              <button
                type="button"
                onClick={() => navigate('/settings')}
                className="qm-btn-tactile px-5 py-2.5 rounded-xl bg-[#FFE681] text-[#17150A] font-bold text-sm inline-flex items-center gap-2"
              >
                <UserPlus className="w-4 h-4" />
                Add Friends
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* TOP 3 PODIUM */}
          <section className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
            {podiumSlots.map((slot) => {
              if (!slot.row) return null;
              const isMe = slot.row.uid === firebaseUser?.uid;
              return (
                <div
                  key={slot.row.uid}
                  className={`qm-card p-5 flex flex-col items-center justify-between text-center gap-3 ${slot.cardClass} ${slot.height} ${slot.order}`}
                >
                  <div className={`flex items-center gap-1.5 font-mono text-xs font-extrabold uppercase ${slot.rankClass}`}>
                    {slot.rank === 1 && <Crown className="w-4 h-4" />}
                    <span>#{slot.rank} Place</span>
                    {isMe && <span>· You</span>}
                  </div>
                  <Avatar src={slot.row.avatarUrl} name={slot.row.username} size={slot.rank === 1 ? 'lg' : 'md'} />
                  <div className="min-w-0 w-full">
                    <p className={`font-display text-xl font-bold truncate ${slot.nameClass}`}>{slot.row.username}</p>
                    <p className={`font-mono text-2xl font-bold tabular-nums mt-0.5 ${slot.scoreClass}`}>
                      {slot.row.points.toLocaleString()}
                    </p>
                    <p className={`text-xs font-bold font-mono tabular-nums ${slot.subClass}`}>
                      {slot.row.games} game{slot.row.games === 1 ? '' : 's'} · {slot.row.avgAccuracy}% avg
                    </p>
                  </div>
                </div>
              );
            })}
          </section>

          {/* REMAINING RANKINGS LIST */}
          {rest.length > 0 && (
            <section className="qm-card overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[var(--qm-border-subtle)] flex items-center justify-between text-xs font-bold text-[var(--qm-muted)]">
                <span>Player Rankings</span>
                <span>Points</span>
              </div>
              <div className="divide-y divide-[var(--qm-border-subtle)]">
                {rest.map((r, idx) => {
                  const rank = idx + 4;
                  const isMe = r.uid === firebaseUser?.uid;
                  return (
                    <div
                      key={r.uid}
                      className={`px-5 py-3.5 flex items-center justify-between gap-3 ${
                        isMe ? 'bg-[var(--qm-surface-alt)]' : ''
                      }`}
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <span className="font-mono text-sm font-bold w-7 text-[var(--qm-muted)] tabular-nums">
                          #{rank}
                        </span>
                        <Avatar src={r.avatarUrl} name={r.username} size="sm" />
                        <div className="min-w-0">
                          <p className="font-bold text-sm text-[var(--qm-heading)] truncate">
                            {r.username} {isMe && <span className="text-[#20BF78]">(You)</span>}
                          </p>
                          <p className="text-xs font-mono text-[var(--qm-muted)] tabular-nums">
                            {r.games} match{r.games === 1 ? '' : 'es'} · {r.avgAccuracy}% accuracy
                          </p>
                        </div>
                      </div>
                      <span className="font-mono text-base font-bold tabular-nums text-[#20BF78] shrink-0">
                        {r.points.toLocaleString()}
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
