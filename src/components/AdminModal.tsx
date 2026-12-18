import { ChangeEvent, FormEvent, useEffect, useState } from 'react';
import {
  Image as ImageIcon,
  Link2,
  Lock,
  LogOut,
  Minus,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import { AgentDisplayData, CsvDebugInfo } from '../types/dashboard';
import { formatDecimalCount, roundSales } from '../utils/csvParser';
import { AgentAvatar } from './AgentAvatar';

interface AdminModalProps {
  isOpen: boolean;
  onClose: () => void;
  isAdmin: boolean;
  onLoginSuccess: () => void;
  onLogout: () => void;
  sheetUrl: string;
  onSaveSheetUrl: (url: string) => void;
  agents: AgentDisplayData[];
  selectedDate: string;
  initialEditingAgent: AgentDisplayData | null;
  onSaveAgent: (payload: {
    agentKey?: string;
    name: string;
    photo: string | null;
    leads: number;
    sales: number;
  }) => void;
  onSetAgentDailyCounts: (
    agentKey: string,
    targetLeads: number,
    targetSales: number
  ) => void;
  onDeleteManualAgent: (agentKey: string) => void;
  onClearAllAdjustments: () => void;
  backgroundImage: string | null;
  overlayOpacity: number;
  onChangeBackgroundImage: (url: string | null) => void;
  onChangeOverlayOpacity: (opacity: number) => void;
  onResetBackground: () => void;
  csvDebug: CsvDebugInfo;
}

function compressImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 256;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.onerror = () => reject(new Error('Could not load selected image'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });
}

function compressBackgroundImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxWidth = 1600;
        const maxHeight = 1000;
        let { width, height } = img;
        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }
        if (height > maxHeight) {
          width = Math.round((width * maxHeight) / height);
          height = maxHeight;
        }
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, width);
        canvas.height = Math.max(1, height);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.onerror = () => reject(new Error('Could not load background image'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Failed to read background file'));
    reader.readAsDataURL(file);
  });
}

export function AdminModal({
  isOpen,
  onClose,
  isAdmin,
  onLoginSuccess,
  onLogout,
  sheetUrl,
  onSaveSheetUrl,
  agents,
  selectedDate,
  initialEditingAgent,
  onSaveAgent,
  onSetAgentDailyCounts,
  onDeleteManualAgent,
  onClearAllAdjustments,
  backgroundImage,
  overlayOpacity,
  onChangeBackgroundImage,
  onChangeOverlayOpacity,
  onResetBackground,
  csvDebug,
}: AdminModalProps) {
  const [username, setUsername] = useState('');
  const [passcode, setPasscode] = useState('');
  const [loginError, setLoginError] = useState('');

  const [urlDraft, setUrlDraft] = useState(sheetUrl);
  const [bgUrlDraft, setBgUrlDraft] = useState(
    backgroundImage && !backgroundImage.startsWith('data:') ? backgroundImage : ''
  );
  const [bgError, setBgError] = useState('');

  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [nameInput, setNameInput] = useState('');
  const [photoInput, setPhotoInput] = useState<string | null>(null);
  const [leadsInput, setLeadsInput] = useState('0');
  const [salesInput, setSalesInput] = useState('0');
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setUrlDraft(sheetUrl);
    setBgUrlDraft(
      backgroundImage && !backgroundImage.startsWith('data:') ? backgroundImage : ''
    );
    setBgError('');
    setLoginError('');
    if (!isAdmin) {
      setPasscode('');
    }

    if (initialEditingAgent) {
      setEditingKey(initialEditingAgent.agentKey);
      setNameInput(initialEditingAgent.name);
      setPhotoInput(initialEditingAgent.photo);
      setLeadsInput(String(initialEditingAgent.leads));
      setSalesInput(String(initialEditingAgent.sales));
      setFormError('');
    } else {
      setEditingKey(null);
      setNameInput('');
      setPhotoInput(null);
      setLeadsInput('0');
      setSalesInput('0');
      setFormError('');
    }
  }, [isOpen, isAdmin, initialEditingAgent, sheetUrl, backgroundImage]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleLoginSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (username.trim() === 'admin313' && passcode === '786313') {
      setLoginError('');
      setUsername('');
      setPasscode('');
      onLoginSuccess();
    } else {
      setLoginError('Access Denied: Invalid Username or Passcode');
    }
  };

  const handlePhotoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFile(file);
      setPhotoInput(dataUrl);
      setFormError('');
    } catch {
      setFormError('Could not process that image file. Try a PNG or JPG.');
    }
    e.target.value = '';
  };

  const handleBackgroundUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressBackgroundImage(file);
      onChangeBackgroundImage(dataUrl);
      setBgUrlDraft('');
      setBgError('');
    } catch {
      setBgError('Could not process that background image. Try a JPG or PNG.');
    }
    e.target.value = '';
  };

  const startEditingAgent = (agent: AgentDisplayData) => {
    setEditingKey(agent.agentKey);
    setNameInput(agent.name);
    setPhotoInput(agent.photo);
    setLeadsInput(String(agent.leads));
    setSalesInput(String(agent.sales));
    setFormError('');
  };

  const resetFormToNew = () => {
    setEditingKey(null);
    setNameInput('');
    setPhotoInput(null);
    setLeadsInput('0');
    setSalesInput('0');
    setFormError('');
  };

  const handleSaveAgentSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmedName = nameInput.trim().replace(/\s+/g, ' ');
    if (!trimmedName) {
      setFormError('Agent name is required.');
      return;
    }
    const parsedLeads = roundSales(Math.max(0, Number(leadsInput) || 0));
    const parsedSales = roundSales(Math.max(0, Number(salesInput) || 0));

    onSaveAgent({
      agentKey: editingKey ?? undefined,
      name: trimmedName,
      photo: photoInput,
      leads: parsedLeads,
      sales: parsedSales,
    });
    resetFormToNew();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isAdmin ? 'Admin Agent & Sheet Management' : 'Admin Login'}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
    >
      <div className="relative w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-2xl border border-cyan-500/30 bg-[#131b2e] shadow-[0_0_50px_rgba(14,165,233,0.2)]">
        {/* Modal Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-800 bg-[#131b2e]/95 px-6 py-4 backdrop-blur-md">
          <div className="flex items-center gap-3">
            {!isAdmin && (
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-cyan-500/30 bg-cyan-500/10 text-cyan-400 shadow-[0_0_18px_rgba(34,211,238,0.18)]">
                <Lock className="h-5 w-5" />
              </span>
            )}
            <div>
              <h2 className="font-display text-lg font-bold tracking-wide text-white">
                {isAdmin ? 'SPARKS BPO — Admin Panel' : 'Admin Login'}
              </h2>
              <p className="text-xs text-slate-400">
                {isAdmin
                  ? `Connected CSV settings, photo uploads & count adjustments for ${selectedDate}`
                  : 'Enter your admin username and passcode to unlock controls.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {!isAdmin ? (
          <form onSubmit={handleLoginSubmit} className="space-y-5 p-6 max-w-md mx-auto">
            <div>
              <label
                htmlFor="admin-username"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-300"
              >
                Username
              </label>
              <input
                id="admin-username"
                type="text"
                required
                value={username}
                onChange={(e) => {
                  setUsername(e.target.value);
                  if (loginError) setLoginError('');
                }}
                placeholder="Enter admin username"
                autoComplete="username"
                className="mt-1.5 w-full rounded-lg border border-slate-700 bg-[#0b0f19] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/30"
              />
            </div>

            <div>
              <label
                htmlFor="admin-passcode"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-300"
              >
                Passcode
              </label>
              <input
                id="admin-passcode"
                type="password"
                required
                value={passcode}
                onChange={(e) => {
                  setPasscode(e.target.value);
                  if (loginError) setLoginError('');
                }}
                placeholder="Enter secret passcode"
                autoComplete="current-password"
                className="mt-1.5 w-full rounded-lg border border-slate-700 bg-[#0b0f19] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/30"
              />
            </div>

            {loginError && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs font-semibold text-rose-300"
              >
                <Lock className="h-3.5 w-3.5 shrink-0 text-rose-400" />
                <span>{loginError}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-3 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[40px] rounded-lg border border-slate-700 px-4 py-2 text-xs font-semibold text-slate-300 hover:border-slate-500 hover:text-white transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-gradient-to-r from-blue-600 to-sky-500 px-5 py-2 text-xs font-bold tracking-wider text-white shadow-[0_0_20px_rgba(14,165,233,0.4)] hover:brightness-110 transition-all"
              >
                <Lock className="h-3.5 w-3.5" />
                <span>UNLOCK ADMIN</span>
              </button>
            </div>

            {/* Tiny CSV Debug Badge for verifying live columns & Bilal Awan parsed rows */}
            <details className="rounded-lg border border-slate-800 bg-[#0b0f19]/80 px-3 py-2 text-[11px] text-slate-400">
              <summary className="cursor-pointer select-none font-mono font-semibold text-cyan-300/90 hover:text-cyan-200">
                CSV Debug · Disp Col [{csvDebug.dispositionColIndex}] · {csvDebug.bilalRows.length} Bilal Row(s) / {csvDebug.totalRows} Total
              </summary>
              <div className="mt-2.5 space-y-2.5 border-t border-slate-800/80 pt-2.5 font-mono text-[10px] leading-relaxed">
                <div>
                  <span className="block font-semibold uppercase tracking-wider text-slate-300">
                    Raw Headers ({csvDebug.headers.length}):
                  </span>
                  {csvDebug.headers.length === 0 ? (
                    <span className="text-slate-500">No header row detected</span>
                  ) : (
                    <div className="mt-1 flex flex-wrap gap-1">
                      {csvDebug.headers.map((h, i) => (
                        <span
                          key={`${h}-${i}`}
                          className={`rounded px-1.5 py-0.5 ${
                            i === csvDebug.dispositionColIndex
                              ? 'border border-cyan-400/50 bg-cyan-500/15 text-cyan-200'
                              : 'bg-slate-800/80 text-slate-300'
                          }`}
                        >
                          [{i}] {h || '(empty)'}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <span className="block font-semibold uppercase tracking-wider text-slate-300">
                    Bilal Awan Parsed Rows ({csvDebug.bilalRows.length}):
                  </span>
                  {csvDebug.bilalRows.length === 0 ? (
                    <span className="text-slate-500">No rows matched &quot;Bilal Awan&quot;</span>
                  ) : (
                    <div className="mt-1 space-y-1.5 max-h-40 overflow-y-auto pr-1">
                      {csvDebug.bilalRows.map((row, idx) => (
                        <div
                          key={`${row.timestampRaw}-${idx}`}
                          className="rounded border border-slate-800 bg-[#131b2e]/80 p-2 text-slate-300 break-words"
                        >
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span className="text-white font-bold">
                              L: {formatDecimalCount(row.leadValue)}
                            </span>
                            <span className="text-emerald-400 font-bold">
                              S: {formatDecimalCount(row.saleValue)}
                            </span>
                            <span className="text-cyan-300">
                              Disp: &quot;{row.disposition}&quot;
                            </span>
                          </div>
                          {row.rawCells && (
                            <div className="mt-1 text-[9px] text-slate-400">
                              [{row.rawCells.map((c) => `"${c}"`).join(', ')}]
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </details>
          </form>
        ) : (
          <div className="space-y-6 p-6">
            {/* Google Sheet CSV URL Config */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onSaveSheetUrl(urlDraft);
              }}
              className="rounded-xl border border-cyan-500/25 bg-[#0b0f19]/70 p-4 space-y-2.5"
            >
              <label
                htmlFor="admin-sheet-url"
                className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-cyan-300"
              >
                <Link2 className="h-3.5 w-3.5" />
                <span>Live Google Sheet CSV URL</span>
              </label>
              <div className="flex flex-col gap-2.5 sm:flex-row">
                <input
                  id="admin-sheet-url"
                  type="url"
                  value={urlDraft}
                  onChange={(e) => setUrlDraft(e.target.value)}
                  placeholder="https://docs.google.com/spreadsheets/d/.../pub?output=csv"
                  className="flex-1 rounded-lg border border-slate-700 bg-[#131b2e] px-3.5 py-2 text-xs font-mono text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                />
                <button
                  type="submit"
                  className="min-h-[38px] rounded-lg bg-blue-600 px-4 py-2 text-xs font-bold uppercase tracking-wider text-white hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0"
                >
                  Save & Sync CSV
                </button>
              </div>
            </form>

            {/* Background Image Settings */}
            <div className="rounded-xl border border-cyan-500/25 bg-[#0b0f19]/70 p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-cyan-300">
                  <ImageIcon className="h-3.5 w-3.5" />
                  <span>Background Image</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onResetBackground();
                    setBgUrlDraft('');
                    setBgError('');
                  }}
                  className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-1 text-xs font-semibold text-slate-300 hover:border-cyan-400/60 hover:text-white transition-colors"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Reset to Default Dark</span>
                </button>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-12 md:items-center">
                {/* Live Mini Preview */}
                <div className="relative h-24 w-full overflow-hidden rounded-lg border border-slate-700 bg-[#0b0f19] md:col-span-3">
                  {backgroundImage && (
                    <div
                      className="absolute inset-0 bg-cover bg-center"
                      style={{ backgroundImage: `url("${backgroundImage.replace(/"/g, '\\"')}")` }}
                    />
                  )}
                  <div
                    className="absolute inset-0"
                    style={{
                      backgroundColor: `rgba(11, 15, 25, ${overlayOpacity})`,
                    }}
                  />
                  <div className="relative flex h-full items-center justify-center px-2 text-center text-[11px] font-semibold tracking-wider text-slate-200">
                    {backgroundImage ? 'Active Backdrop' : 'Default Dark (#0b0f19)'}
                  </div>
                </div>

                {/* Controls: Upload, URL, Overlay Opacity */}
                <div className="space-y-3 md:col-span-9">
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const trimmed = bgUrlDraft.trim();
                      if (!trimmed) {
                        setBgError('Paste a direct image URL or upload a file.');
                        return;
                      }
                      onChangeBackgroundImage(trimmed);
                      setBgError('');
                    }}
                    className="flex flex-col gap-2 sm:flex-row"
                  >
                    <input
                      type="url"
                      value={bgUrlDraft}
                      onChange={(e) => {
                        setBgUrlDraft(e.target.value);
                        if (bgError) setBgError('');
                      }}
                      placeholder="Paste direct image URL (https://...)"
                      aria-label="Direct background image URL"
                      className="flex-1 rounded-lg border border-slate-700 bg-[#131b2e] px-3.5 py-2 text-xs font-mono text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="min-h-[38px] rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-3.5 py-2 text-xs font-bold uppercase tracking-wider text-cyan-200 hover:bg-cyan-500/25 transition-colors whitespace-nowrap shrink-0"
                    >
                      Apply URL
                    </button>
                    <label className="inline-flex min-h-[38px] cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-bold uppercase tracking-wider text-white hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0">
                      <Upload className="h-3.5 w-3.5" />
                      <span>Upload File</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleBackgroundUpload}
                        className="sr-only"
                      />
                    </label>
                  </form>

                  <div className="flex flex-wrap items-center gap-3">
                    <label
                      htmlFor="bg-overlay-opacity"
                      className="text-xs font-semibold text-slate-300 whitespace-nowrap"
                    >
                      Dark Overlay Opacity
                    </label>
                    <input
                      id="bg-overlay-opacity"
                      type="range"
                      min={0}
                      max={95}
                      step={1}
                      value={Math.round(overlayOpacity * 100)}
                      onChange={(e) =>
                        onChangeOverlayOpacity(Number(e.target.value) / 100)
                      }
                      className="h-2 flex-1 min-w-[140px] cursor-pointer accent-cyan-400"
                    />
                    <span className="w-10 text-right font-mono text-xs font-bold tabular-nums text-cyan-300">
                      {Math.round(overlayOpacity * 100)}%
                    </span>
                  </div>

                  {bgError && (
                    <p className="text-xs font-medium text-rose-400">{bgError}</p>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Left: Edit / Add Agent & Photo Form */}
              <form
                onSubmit={handleSaveAgentSubmit}
                className="space-y-4 rounded-xl border border-slate-800 bg-[#0b0f19]/70 p-5 lg:col-span-5"
              >
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-sm font-bold uppercase tracking-wider text-cyan-300">
                    {editingKey ? 'Edit Agent' : 'Add Manual Agent'}
                  </h3>
                  {editingKey && (
                    <button
                      type="button"
                      onClick={resetFormToNew}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-slate-400 hover:text-white"
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      New Agent
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-4 pt-1">
                  <AgentAvatar
                    name={nameInput || 'A'}
                    photo={photoInput}
                    size="lg"
                  />
                  <div className="space-y-2">
                    <label className="inline-flex min-h-[36px] cursor-pointer items-center gap-2 rounded-lg border border-cyan-500/35 bg-[#131b2e] px-3 py-1.5 text-xs font-semibold text-cyan-200 hover:border-cyan-400/70 transition-colors">
                      <Upload className="h-3.5 w-3.5" />
                      <span>Upload Photo</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handlePhotoUpload}
                        className="sr-only"
                      />
                    </label>
                    {photoInput && (
                      <div>
                        <button
                          type="button"
                          onClick={() => setPhotoInput(null)}
                          className="text-xs font-medium text-slate-400 hover:text-rose-400 transition-colors"
                        >
                          Remove photo (use initial)
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="agent-name-input"
                    className="block text-xs font-semibold uppercase tracking-wider text-slate-300"
                  >
                    Agent Name
                  </label>
                  <input
                    id="agent-name-input"
                    type="text"
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    placeholder="e.g. Jordan Tate"
                    className="mt-1.5 w-full rounded-lg border border-slate-700 bg-[#131b2e] px-3.5 py-2 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="agent-leads-input"
                      className="block text-xs font-semibold uppercase tracking-wider text-slate-300"
                    >
                      Leads ({selectedDate})
                    </label>
                    <input
                      id="agent-leads-input"
                      type="number"
                      min={0}
                      step="0.5"
                      value={leadsInput}
                      onChange={(e) => setLeadsInput(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-slate-700 bg-[#131b2e] px-3 py-2 font-mono text-sm font-bold tabular-nums text-white focus:border-cyan-400 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="agent-sales-input"
                      className="block text-xs font-semibold uppercase tracking-wider text-slate-300"
                    >
                      Sales ({selectedDate})
                    </label>
                    <input
                      id="agent-sales-input"
                      type="number"
                      min={0}
                      step="0.5"
                      value={salesInput}
                      onChange={(e) => setSalesInput(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-slate-700 bg-[#131b2e] px-3 py-2 font-mono text-sm font-bold tabular-nums text-emerald-400 focus:border-cyan-400 focus:outline-none"
                    />
                  </div>
                </div>

                {formError && (
                  <p className="text-xs font-medium text-rose-400">{formError}</p>
                )}

                <button
                  type="submit"
                  className="w-full min-h-[40px] rounded-lg bg-gradient-to-r from-blue-600 to-sky-500 px-4 py-2 text-xs font-bold uppercase tracking-wider text-white shadow-[0_0_18px_rgba(14,165,233,0.35)] hover:brightness-110 transition-all"
                >
                  {editingKey ? 'Save Changes' : 'Add Agent'}
                </button>
              </form>

              {/* Right: Live Agents & Quick Adjust */}
              <div className="space-y-3 lg:col-span-7">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-sm font-bold uppercase tracking-wider text-white">
                    Agents ({agents.length})
                  </h3>
                  <span className="text-xs text-slate-400">
                    Adjust counts for {selectedDate}
                  </span>
                </div>

                {agents.length === 0 ? (
                  <div className="rounded-xl border border-slate-800 bg-[#0b0f19]/60 p-8 text-center text-xs text-slate-400">
                    No agents loaded yet. Connect your Google Sheet CSV URL above or add an agent manually.
                  </div>
                ) : (
                  <div className="max-h-[380px] space-y-2.5 overflow-y-auto pr-1">
                    {agents.map((agent) => {
                      const isEditingThis = editingKey === agent.agentKey;
                      return (
                        <div
                          key={agent.agentKey}
                          className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3 transition-colors ${
                            isEditingThis
                              ? 'border-cyan-400/60 bg-cyan-500/10'
                              : 'border-slate-800 bg-[#0b0f19]/60'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <AgentAvatar name={agent.name} photo={agent.photo} size="sm" />
                            <div className="min-w-0">
                              <span className="block truncate font-display text-sm font-bold uppercase tracking-wide text-white">
                                {agent.name}
                              </span>
                              <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                                CSV: {formatDecimalCount(agent.csvLeads)} L / {formatDecimalCount(agent.csvSales)} S
                              </span>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-3">
                            {/* Leads Stepper */}
                            <div className="flex items-center gap-1 rounded-lg border border-slate-700 bg-[#131b2e] px-1.5 py-1">
                              <span className="px-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                                L
                              </span>
                              <button
                                type="button"
                                aria-label={`Decrease leads for ${agent.name}`}
                                onClick={() =>
                                  onSetAgentDailyCounts(
                                    agent.agentKey,
                                    roundSales(Math.max(0, agent.leads - 0.5)),
                                    agent.sales
                                  )
                                }
                                className="flex h-6 w-6 items-center justify-center rounded text-slate-300 hover:bg-slate-700"
                              >
                                <Minus className="h-3 w-3" />
                              </button>
                              <span className="w-8 text-center font-mono text-xs font-bold tabular-nums text-white">
                                {formatDecimalCount(agent.leads)}
                              </span>
                              <button
                                type="button"
                                aria-label={`Increase leads for ${agent.name}`}
                                onClick={() =>
                                  onSetAgentDailyCounts(
                                    agent.agentKey,
                                    roundSales(agent.leads + 0.5),
                                    agent.sales
                                  )
                                }
                                className="flex h-6 w-6 items-center justify-center rounded text-slate-300 hover:bg-slate-700"
                              >
                                <Plus className="h-3 w-3" />
                              </button>
                            </div>

                            {/* Sales Stepper */}
                            <div className="flex items-center gap-1 rounded-lg border border-slate-700 bg-[#131b2e] px-1.5 py-1">
                              <span className="px-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                                S
                              </span>
                              <button
                                type="button"
                                aria-label={`Decrease sales for ${agent.name}`}
                                onClick={() =>
                                  onSetAgentDailyCounts(
                                    agent.agentKey,
                                    agent.leads,
                                    roundSales(Math.max(0, agent.sales - 0.5))
                                  )
                                }
                                className="flex h-6 w-6 items-center justify-center rounded text-slate-300 hover:bg-slate-700"
                              >
                                <Minus className="h-3 w-3" />
                              </button>
                              <span className="w-8 text-center font-mono text-xs font-bold tabular-nums text-emerald-400">
                                {formatDecimalCount(agent.sales)}
                              </span>
                              <button
                                type="button"
                                aria-label={`Increase sales for ${agent.name}`}
                                onClick={() =>
                                  onSetAgentDailyCounts(
                                    agent.agentKey,
                                    agent.leads,
                                    roundSales(agent.sales + 0.5)
                                  )
                                }
                                className="flex h-6 w-6 items-center justify-center rounded text-slate-300 hover:bg-slate-700"
                              >
                                <Plus className="h-3 w-3" />
                              </button>
                            </div>

                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => startEditingAgent(agent)}
                                aria-label={`Edit ${agent.name}`}
                                title={`Edit ${agent.name}`}
                                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-cyan-500/15 hover:text-cyan-300 transition-colors"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              {agent.isManualOnly && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onDeleteManualAgent(agent.agentKey);
                                    if (editingKey === agent.agentKey) resetFormToNew();
                                  }}
                                  aria-label={`Delete ${agent.name}`}
                                  title={`Delete ${agent.name}`}
                                  className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-500/15 hover:text-rose-400 transition-colors"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-4">
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        onClearAllAdjustments();
                        resetFormToNew();
                      }}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:border-slate-500 hover:text-white transition-colors"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Clear Manual Adjustments
                    </button>
                    <button
                      type="button"
                      onClick={onLogout}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:border-rose-500/50 hover:text-rose-300 transition-colors"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Log Out
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={onClose}
                    className="min-h-[36px] rounded-lg bg-slate-800 px-4 py-1.5 text-xs font-semibold text-white hover:bg-slate-700 transition-colors"
                  >
                    Done
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
