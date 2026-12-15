import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Volume2,
  VolumeX,
  Smartphone,
  Sun,
  Moon,
  Monitor,
  Check,
  Pencil,
  Copy,
  UserPlus,
  Trash2,
  Lock,
  Shield,
  FileText,
  Info,
  LogOut,
  Upload,
  LogIn,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { useToast } from '../contexts/ToastContext';
import { fetchFriendProfiles, uploadImageAsset } from '../services/gameService';
import { COLOR_THEMES } from '../lib/themes';
import { PRESET_AVATARS, sanitizeImageUrl } from '../lib/constants';
import { playTone } from '../lib/audio';
import { Avatar } from '../components/ui/Avatar';
import { Modal } from '../components/ui/Modal';
import type { AppearanceMode, UserProfile } from '../types/game';

export function SettingsPage() {
  const {
    firebaseUser,
    profile,
    isGuest,
    guestName,
    guestAvatar,
    updateUserProfile,
    addFriendByCode,
    removeFriendByUid,
    changeUserPassword,
    logout,
  } = useAuth();
  const { settings, setAppearance, setColorTheme, toggleSound, toggleVibration } = useTheme();
  const { showToast } = useToast();
  const navigate = useNavigate();

  // Edit Profile Modal
  const [editOpen, setEditOpen] = useState(false);
  const [editUsername, setEditUsername] = useState('');
  const [editAvatar, setEditAvatar] = useState('');
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);

  // Friends state
  const [friendCodeInput, setFriendCodeInput] = useState('');
  const [addingFriend, setAddingFriend] = useState(false);
  const [friendList, setFriendList] = useState<UserProfile[]>([]);

  // Password & Info Modals
  const [pwdOpen, setPwdOpen] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [changingPwd, setChangingPwd] = useState(false);
  const [legalModal, setLegalModal] = useState<'privacy' | 'terms' | 'about' | null>(null);

  useEffect(() => {
    if (profile?.friends?.length) {
      fetchFriendProfiles(profile.friends).then(setFriendList).catch(() => {});
    } else {
      setFriendList([]);
    }
  }, [profile?.friends]);

  const openEditProfile = () => {
    setEditUsername(profile?.username || guestName);
    setEditAvatar(profile?.avatarUrl || guestAvatar);
    setEditOpen(true);
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingAvatar(true);
    try {
      const url = await uploadImageAsset(file, 'avatars');
      setEditAvatar(url);
      showToast('Avatar uploaded! Click Save Changes to apply.', 'success');
    } catch (err) {
      showToast(
        err instanceof Error
          ? `${err.message} (Ensure Firebase Storage is enabled in your Firebase Console, or choose a preset avatar.)`
          : 'Avatar upload failed.',
        'error',
      );
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await updateUserProfile({
        username: editUsername,
        avatarUrl: sanitizeImageUrl(editAvatar) || PRESET_AVATARS[0].url,
      });
      showToast('Profile updated!', 'success');
      setEditOpen(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update profile.', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAddFriend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!friendCodeInput.trim()) return;
    setAddingFriend(true);
    try {
      const added = await addFriendByCode(friendCodeInput);
      setFriendCodeInput('');
      showToast(`Added ${added.username} to your friends list!`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not add friend.', 'error');
    } finally {
      setAddingFriend(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      showToast('Passwords do not match.', 'error');
      return;
    }
    setChangingPwd(true);
    try {
      await changeUserPassword(newPassword);
      showToast('Password updated successfully!', 'success');
      setNewPassword('');
      setConfirmPassword('');
      setPwdOpen(false);
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/requires-recent-login') {
        showToast('Please log out and sign back in before changing your password.', 'error');
      } else {
        showToast(err instanceof Error ? err.message : 'Could not change password.', 'error');
      }
    } finally {
      setChangingPwd(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    showToast('Logged out of QuizMaster.', 'info');
    navigate('/login');
  };

  const displayName = profile?.username || guestName;
  const avatarUrl = profile?.avatarUrl || guestAvatar;

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-[var(--qm-heading)]">Settings</h1>
        <p className="text-sm text-[var(--qm-secondary)] mt-0.5">
          Customize your profile, game feedback, light or dark appearance, and colour theme.
        </p>
      </div>

      {/* 1. PROFILE SECTION */}
      <section className="qm-card p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <Avatar src={avatarUrl} name={displayName} size="lg" />
            <div className="min-w-0">
              <h2 className="font-display text-2xl font-bold text-[var(--qm-heading)] truncate">{displayName}</h2>
              <p className="text-sm text-[var(--qm-secondary)] truncate">
                {isGuest ? 'Guest Session (unsaved)' : firebaseUser?.email || 'Verified Player'}
              </p>
              {profile && (
                <p className="text-xs font-mono text-[#20BF78] font-bold mt-1">
                  Level {profile.level} · Friend Code: {profile.friendCode}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={openEditProfile}
              className="qm-btn-tactile min-h-[44px] px-4 py-2.5 rounded-xl bg-[var(--qm-primary)] text-[var(--qm-primary-ink)] font-bold text-sm inline-flex items-center gap-2"
            >
              <Pencil className="w-4 h-4" />
              Edit Profile
            </button>
            {profile?.friendCode && (
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard.writeText(profile.friendCode).catch(() => {});
                  showToast(`Friend code ${profile.friendCode} copied!`, 'success');
                }}
                className="min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[var(--qm-surface-alt)] text-[var(--qm-heading)] border border-[var(--qm-border-subtle)] text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Copy className="w-4 h-4" />
                Copy Code
              </button>
            )}
          </div>
        </div>

        {/* Friends Manager (Signed-in Users) */}
        {!isGuest && profile && (
          <div className="pt-4 border-t border-[var(--qm-border-subtle)] space-y-3">
            <h3 className="font-display text-lg font-bold text-[var(--qm-heading)]">Friends ({friendList.length})</h3>
            <form onSubmit={handleAddFriend} className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={friendCodeInput}
                onChange={(e) => setFriendCodeInput(e.target.value.toUpperCase())}
                placeholder="Enter friend code (e.g. QM-AB12CD)"
                className="flex-1 min-h-[44px] px-4 rounded-xl bg-[var(--qm-surface-alt)] text-[var(--qm-text)] border-2 border-[var(--qm-border-subtle)] focus:border-[var(--qm-primary)] focus:outline-none text-sm font-mono uppercase"
              />
              <button
                type="submit"
                disabled={addingFriend || !friendCodeInput.trim()}
                className="qm-btn-tactile min-h-[44px] px-5 py-2 rounded-xl bg-[#FFE681] text-[#17150A] font-bold text-sm inline-flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <UserPlus className="w-4 h-4" />
                {addingFriend ? 'Adding...' : 'Add Friend'}
              </button>
            </form>

            {friendList.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                {friendList.map((f) => (
                  <div
                    key={f.uid}
                    className="p-3 rounded-xl bg-[var(--qm-surface-alt)] border border-[var(--qm-border-subtle)] flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar src={f.avatarUrl} name={f.username} size="xs" />
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[var(--qm-heading)] truncate">{f.username}</p>
                        <p className="text-xs font-mono text-[var(--qm-muted)]">{f.totalPoints.toLocaleString()} pts</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      aria-label={`Remove ${f.username}`}
                      onClick={() => removeFriendByUid(f.uid)}
                      className="p-2 rounded-lg text-[var(--qm-muted)] hover:text-[#FB7185] transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* 2. GAME SETTINGS: SOUND & VIBRATION */}
      <section className="qm-card p-6 space-y-4">
        <h2 className="font-display text-xl font-bold text-[var(--qm-heading)]">Game Settings</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <button
            type="button"
            onClick={async () => {
              const next = !settings.soundEnabled;
              await toggleSound();
              if (next) playTone('correct', true, false);
            }}
            className="min-h-[64px] p-4 rounded-2xl bg-[var(--qm-surface-alt)] border-2 border-[var(--qm-border-subtle)] flex items-center justify-between gap-3 text-left"
          >
            <div className="flex items-center gap-3">
              {settings.soundEnabled ? (
                <Volume2 className="w-5 h-5 text-[#20BF78]" />
              ) : (
                <VolumeX className="w-5 h-5 text-[var(--qm-muted)]" />
              )}
              <div>
                <p className="font-bold text-sm text-[var(--qm-heading)]">Sound Effects</p>
                <p className="text-xs text-[var(--qm-muted)]">Chimes, ticks & fanfare</p>
              </div>
            </div>
            <span
              className={`px-3 py-1 rounded-xl text-xs font-extrabold border border-[var(--qm-border)] ${
                settings.soundEnabled
                  ? 'bg-[#20BF78] text-[#07140F]'
                  : 'bg-[var(--qm-surface)] text-[var(--qm-text)]'
              }`}
            >
              {settings.soundEnabled ? 'ON' : 'OFF'}
            </span>
          </button>

          <button
            type="button"
            onClick={async () => {
              const next = !settings.vibrationEnabled;
              await toggleVibration();
              if (next) playTone('click', false, true);
            }}
            className="min-h-[64px] p-4 rounded-2xl bg-[var(--qm-surface-alt)] border-2 border-[var(--qm-border-subtle)] flex items-center justify-between gap-3 text-left"
          >
            <div className="flex items-center gap-3">
              <Smartphone className={`w-5 h-5 ${settings.vibrationEnabled ? 'text-[#20BF78]' : 'text-[var(--qm-muted)]'}`} />
              <div>
                <p className="font-bold text-sm text-[var(--qm-heading)]">Vibration</p>
                <p className="text-xs text-[var(--qm-muted)]">Tactile feedback on mobile</p>
              </div>
            </div>
            <span
              className={`px-3 py-1 rounded-xl text-xs font-extrabold border border-[var(--qm-border)] ${
                settings.vibrationEnabled
                  ? 'bg-[#20BF78] text-[#07140F]'
                  : 'bg-[var(--qm-surface)] text-[var(--qm-text)]'
              }`}
            >
              {settings.vibrationEnabled ? 'ON' : 'OFF'}
            </span>
          </button>
        </div>
      </section>

      {/* 3. APPEARANCE: SYSTEM | LIGHT | DARK */}
      <section className="qm-card p-6 space-y-4">
        <div>
          <h2 className="font-display text-xl font-bold text-[var(--qm-heading)]">Appearance</h2>
          <p className="text-xs text-[var(--qm-secondary)]">Switch seamlessly between dark forest arcade and crisp daylight mode.</p>
        </div>
        <div className="grid grid-cols-3 gap-3">
          {(
            [
              { id: 'system', label: 'System', icon: Monitor },
              { id: 'light', label: 'Light', icon: Sun },
              { id: 'dark', label: 'Dark', icon: Moon },
            ] as { id: AppearanceMode; label: string; icon: typeof Sun }[]
          ).map((opt) => {
            const Icon = opt.icon;
            const active = settings.appearance === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setAppearance(opt.id)}
                className={`min-h-[58px] p-3.5 rounded-2xl border-2 font-bold text-sm flex flex-col sm:flex-row items-center justify-center gap-2 transition-all ${
                  active
                    ? 'bg-[var(--qm-primary)] text-[var(--qm-primary-ink)] border-[var(--qm-border)] shadow-[0_4px_0_var(--qm-shadow)]'
                    : 'bg-[var(--qm-surface-alt)] text-[var(--qm-heading)] border-[var(--qm-border-subtle)] hover:border-[var(--qm-border)]'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 4. COLOUR THEMES (ALL 10 THEMES) */}
      <section className="qm-card p-6 space-y-4">
        <div>
          <h2 className="font-display text-xl font-bold text-[var(--qm-heading)]">Colour Themes</h2>
          <p className="text-xs text-[var(--qm-secondary)]">Pick your favorite QuizMaster palette — saved automatically to your account.</p>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
          {COLOR_THEMES.map((theme) => {
            const active = settings.colorTheme === theme.id;
            return (
              <button
                key={theme.id}
                type="button"
                onClick={async () => {
                  playTone('click', settings.soundEnabled, settings.vibrationEnabled);
                  await setColorTheme(theme.id);
                  showToast(`${theme.name} theme applied!`, 'success');
                }}
                className={`p-3.5 rounded-2xl border-2 text-left transition-all flex flex-col gap-2.5 min-h-[96px] ${
                  active
                    ? 'border-[var(--qm-border)] bg-[var(--qm-surface-alt)] shadow-[0_4px_0_var(--qm-shadow)] -translate-y-0.5'
                    : 'border-[var(--qm-border-subtle)] bg-[var(--qm-surface-alt)] hover:border-[var(--qm-border)]'
                }`}
              >
                <div className="flex items-center justify-between w-full">
                  <div className="flex items-center -space-x-1.5">
                    <span
                      className="w-6 h-6 rounded-full border-2 border-[#E8E4D5]"
                      style={{ backgroundColor: theme.swatchBg }}
                    />
                    <span
                      className="w-6 h-6 rounded-full border-2 border-[#E8E4D5]"
                      style={{ backgroundColor: theme.swatchPrimary }}
                    />
                  </div>
                  {active && <Check className="w-4 h-4 text-[#20BF78] stroke-[3]" />}
                </div>
                <div>
                  <p className="font-display text-sm font-bold leading-tight text-[var(--qm-heading)]">{theme.name}</p>
                  <p className="text-[11px] text-[var(--qm-muted)] leading-tight mt-0.5">{theme.description}</p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 5. OTHER SETTINGS */}
      <section className="qm-card overflow-hidden">
        <div className="px-6 py-4 border-b border-[var(--qm-border-subtle)]">
          <h2 className="font-display text-xl font-bold text-[var(--qm-heading)]">Account & Info</h2>
        </div>
        <div className="divide-y divide-[var(--qm-border-subtle)]">
          {!isGuest && (
            <button
              type="button"
              onClick={() => setPwdOpen(true)}
              className="w-full min-h-[56px] px-6 py-3.5 flex items-center justify-between hover:bg-[var(--qm-surface-alt)] transition-colors text-left"
            >
              <span className="flex items-center gap-3 text-sm font-bold text-[var(--qm-heading)]">
                <Lock className="w-4 h-4 text-[var(--qm-muted)]" />
                Change Password
              </span>
              <span className="text-xs font-semibold text-[var(--qm-muted)]">Update</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setLegalModal('privacy')}
            className="w-full min-h-[56px] px-6 py-3.5 flex items-center justify-between hover:bg-[var(--qm-surface-alt)] transition-colors text-left"
          >
            <span className="flex items-center gap-3 text-sm font-bold text-[var(--qm-heading)]">
              <Shield className="w-4 h-4 text-[var(--qm-muted)]" />
              Privacy Policy
            </span>
            <span className="text-xs font-semibold text-[var(--qm-muted)]">Read</span>
          </button>
          <button
            type="button"
            onClick={() => setLegalModal('terms')}
            className="w-full min-h-[56px] px-6 py-3.5 flex items-center justify-between hover:bg-[var(--qm-surface-alt)] transition-colors text-left"
          >
            <span className="flex items-center gap-3 text-sm font-bold text-[var(--qm-heading)]">
              <FileText className="w-4 h-4 text-[var(--qm-muted)]" />
              Terms & Conditions
            </span>
            <span className="text-xs font-semibold text-[var(--qm-muted)]">Read</span>
          </button>
          <button
            type="button"
            onClick={() => setLegalModal('about')}
            className="w-full min-h-[56px] px-6 py-3.5 flex items-center justify-between hover:bg-[var(--qm-surface-alt)] transition-colors text-left"
          >
            <span className="flex items-center gap-3 text-sm font-bold text-[var(--qm-heading)]">
              <Info className="w-4 h-4 text-[var(--qm-muted)]" />
              About QuizMaster
            </span>
            <span className="text-xs font-semibold text-[var(--qm-muted)]">Info</span>
          </button>
          {isGuest ? (
            <button
              type="button"
              onClick={() => navigate('/login')}
              className="w-full min-h-[56px] px-6 py-3.5 flex items-center justify-between hover:bg-[var(--qm-surface-alt)] transition-colors text-left text-[#20BF78]"
            >
              <span className="flex items-center gap-3 text-sm font-bold">
                <LogIn className="w-4 h-4" />
                Sign In / Create Account
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleLogout}
              className="w-full min-h-[56px] px-6 py-3.5 flex items-center justify-between hover:bg-[var(--qm-surface-alt)] transition-colors text-left text-[#FB7185]"
            >
              <span className="flex items-center gap-3 text-sm font-bold">
                <LogOut className="w-4 h-4" />
                Log Out
              </span>
            </button>
          )}
        </div>
      </section>

      {/* EDIT PROFILE MODAL */}
      <Modal open={editOpen} onClose={() => setEditOpen(false)} title="Edit Profile" subtitle="Pick an illustrated avatar, upload a photo, or update your username.">
        <form onSubmit={handleSaveProfile} className="space-y-5">
          <div className="flex items-center gap-4">
            <Avatar src={editAvatar} name={editUsername} size="lg" />
            <div className="space-y-1.5 flex-1">
              <label className="qm-btn-tactile inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[var(--qm-surface-alt)] text-[var(--qm-heading)] text-xs font-bold cursor-pointer">
                <Upload className="w-4 h-4" />
                {uploadingAvatar ? 'Uploading...' : 'Upload Photo'}
                <input
                  type="file"
                  accept="image/*"
                  disabled={uploadingAvatar || isGuest}
                  onChange={handleAvatarUpload}
                  className="hidden"
                />
              </label>
              <p className="text-[11px] text-[var(--qm-muted)]">
                {isGuest ? 'Sign in to upload custom photos, or choose a preset below.' : 'PNG/JPG up to 4 MB via Firebase Storage.'}
              </p>
            </div>
          </div>

          <div>
            <p className="text-xs font-bold text-[var(--qm-muted)] mb-2">Choose a Mascot Avatar</p>
            <div className="grid grid-cols-4 gap-2.5">
              {PRESET_AVATARS.map((av) => (
                <button
                  key={av.id}
                  type="button"
                  onClick={() => setEditAvatar(av.url)}
                  className={`p-1.5 rounded-2xl border-2 transition-all flex flex-col items-center gap-1 ${
                    editAvatar === av.url
                      ? 'border-[#20BF78] bg-[var(--qm-surface-alt)]'
                      : 'border-[var(--qm-border-subtle)] bg-[var(--qm-surface)]'
                  }`}
                >
                  <Avatar src={av.url} name={av.label} size="md" />
                  <span className="text-[10px] font-bold text-[var(--qm-text)] truncate w-full text-center">{av.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[var(--qm-muted)] mb-1.5" htmlFor="edit-username">
              Username
            </label>
            <input
              id="edit-username"
              type="text"
              required
              minLength={2}
              maxLength={40}
              value={editUsername}
              onChange={(e) => setEditUsername(e.target.value)}
              className="w-full min-h-[46px] px-4 rounded-xl bg-[var(--qm-surface-alt)] text-[var(--qm-text)] border-2 border-[var(--qm-border-subtle)] text-sm font-semibold"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[var(--qm-muted)] mb-1.5" htmlFor="edit-avatar-url">
              Or Custom Image URL (optional)
            </label>
            <input
              id="edit-avatar-url"
              type="url"
              value={editAvatar.startsWith('/src/') ? '' : editAvatar}
              onChange={(e) => setEditAvatar(e.target.value)}
              placeholder="https://..."
              className="w-full min-h-[44px] px-4 rounded-xl bg-[var(--qm-surface-alt)] text-[var(--qm-text)] border-2 border-[var(--qm-border-subtle)] text-sm"
            />
          </div>

          <div className="flex justify-end gap-2.5">
            <button type="button" onClick={() => setEditOpen(false)} className="px-4 py-2.5 rounded-xl bg-[var(--qm-surface-alt)] text-[var(--qm-heading)] border border-[var(--qm-border-subtle)] text-sm font-bold">
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingProfile}
              className="qm-btn-tactile px-5 py-2.5 rounded-xl bg-[var(--qm-primary)] text-[var(--qm-primary-ink)] text-sm font-bold disabled:opacity-50"
            >
              {savingProfile ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </Modal>

      {/* CHANGE PASSWORD MODAL */}
      <Modal open={pwdOpen} onClose={() => setPwdOpen(false)} title="Change Password" subtitle="Applies to Email & Password accounts.">
        <form onSubmit={handleChangePassword} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-[var(--qm-muted)] mb-1.5" htmlFor="new-pwd">
              New Password
            </label>
            <input
              id="new-pwd"
              type="password"
              required
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full min-h-[46px] px-4 rounded-xl bg-[var(--qm-surface-alt)] text-[var(--qm-text)] border-2 border-[var(--qm-border-subtle)] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[var(--qm-muted)] mb-1.5" htmlFor="confirm-pwd">
              Confirm New Password
            </label>
            <input
              id="confirm-pwd"
              type="password"
              required
              minLength={6}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full min-h-[46px] px-4 rounded-xl bg-[var(--qm-surface-alt)] text-[var(--qm-text)] border-2 border-[var(--qm-border-subtle)] text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setPwdOpen(false)} className="px-4 py-2.5 rounded-xl bg-[var(--qm-surface-alt)] text-[var(--qm-heading)] border border-[var(--qm-border-subtle)] text-sm font-bold">
              Cancel
            </button>
            <button
              type="submit"
              disabled={changingPwd}
              className="qm-btn-tactile px-5 py-2.5 rounded-xl bg-[var(--qm-primary)] text-[var(--qm-primary-ink)] text-sm font-bold disabled:opacity-50"
            >
              {changingPwd ? 'Updating...' : 'Update Password'}
            </button>
          </div>
        </form>
      </Modal>

      {/* PRIVACY / TERMS / ABOUT MODAL */}
      <Modal
        open={Boolean(legalModal)}
        onClose={() => setLegalModal(null)}
        title={
          legalModal === 'privacy'
            ? 'Privacy Policy'
            : legalModal === 'terms'
              ? 'Terms & Conditions'
              : 'About QuizMaster'
        }
      >
        <div className="space-y-3 text-sm text-[var(--qm-text)] leading-relaxed">
          {legalModal === 'privacy' && (
            <>
              <p>
                QuizMaster stores only your chosen username, avatar, gameplay statistics, theme preferences, and verified leaderboard entries in Cloud Firestore.
              </p>
              <p>
                Your account email address is isolated in a private document readable only by you and authorized administrators—it is never shown on public leaderboards.
              </p>
            </>
          )}
          {legalModal === 'terms' && (
            <>
              <p>
                Play fairly! All QuizMaster answers are verified server-side and answer keys remain locked until your choice is submitted.
              </p>
              <p>
                Administrators reserve the right to manage trivia categories, questions, and remove abusive usernames from public leaderboards.
              </p>
            </>
          )}
          {legalModal === 'about' && (
            <>
              <p>
                <strong className="text-[var(--qm-heading)]">QuizMaster</strong> is a responsive online trivia game designed for phones, tablets, and desktops.
              </p>
              <p>
                Enjoy Classic, Blitz 60s, Mastery 30, Survival, Today’s Challenge, and live Play with Friends rooms with 10 handcrafted colour themes.
              </p>
            </>
          )}
        </div>
      </Modal>
    </div>
  );
}
