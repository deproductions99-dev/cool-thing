import { useRef, useState } from 'react';
import { ArrowLeft, Download, Upload, Trash2, Check } from 'lucide-react';
import { SaveData } from '../types/game';
import { CAR_CATALOG } from '../data/cars';
import { exportSaveJson, getDriverLevel, parseImportedSave } from '../utils/storage';
import { racingAudio } from '../utils/audio';

interface DataScreenProps {
  save: SaveData;
  onBack: () => void;
  onRenameDriver: (name: string) => void;
  onImportSave: (data: SaveData) => void;
  onResetSave: () => void;
}

export function DataScreen({ save, onBack, onRenameDriver, onImportSave, onResetSave }: DataScreenProps) {
  const [nameInput, setNameInput] = useState(save.driverName);
  const [confirmReset, setConfirmReset] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const level = getDriverLevel(save.xp);

  const showStatus = (msg: string) => {
    setStatusMsg(msg);
    window.setTimeout(() => setStatusMsg(null), 3000);
  };

  const handleSaveName = () => {
    const trimmed = nameInput.trim();
    if (!trimmed) return;
    onRenameDriver(trimmed.slice(0, 24));
    racingAudio.playUiClick();
    showStatus('Driver profile name updated.');
  };

  const handleExport = () => {
    const json = exportSaveJson(save);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `beyond-limits-save-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showStatus('Save file exported.');
  };

  const handleImportFile = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = parseImportedSave(String(reader.result || ''));
      if (!parsed) {
        showStatus('Invalid save file format.');
        return;
      }
      onImportSave(parsed);
      setNameInput(parsed.driverName);
      showStatus('Save data restored successfully.');
    };
    reader.readAsText(file);
  };

  const formatTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div className="relative w-full h-full bg-[#060911] overflow-y-auto clean-scroll">
      <div className="max-w-5xl mx-auto px-5 md:px-8 py-6 pb-16">
        <header className="flex items-center justify-between gap-4 pb-6 border-b border-white/10">
          <div className="flex items-center gap-4">
            <button
              onClick={() => {
                racingAudio.playUiClick();
                onBack();
              }}
              className="flex items-center gap-2 px-3.5 py-2 bg-white/5 hover:bg-white/10 border border-white/15 rounded-md text-sm text-white cursor-pointer transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Menu</span>
            </button>
            <div>
              <h1 className="font-display font-extrabold text-2xl md:text-3xl uppercase tracking-wider text-white">
                Data & Profile
              </h1>
              <p className="text-xs text-slate-400">Career telemetry, race history, and local save backup</p>
            </div>
          </div>

          {statusMsg && (
            <span className="text-xs font-medium text-emerald-300">{statusMsg}</span>
          )}
        </header>

        {/* Driver profile & KPI overview */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mt-6">
          <div className="p-5 bg-[#0c111c] border border-white/12 rounded-lg lg:col-span-1">
            <label className="text-xs uppercase tracking-wider text-slate-400">Driver Name</label>
            <div className="flex gap-2 mt-2">
              <input
                type="text"
                value={nameInput}
                maxLength={24}
                onChange={(e) => setNameInput(e.target.value)}
                className="flex-1 px-3 py-2 bg-black/40 border border-white/15 rounded-md text-sm text-white focus:outline-none focus:border-[#ff6b1a]"
              />
              <button
                onClick={handleSaveName}
                className="px-3 py-2 bg-[#ff6b1a] hover:bg-[#ff7f3b] text-white rounded-md cursor-pointer"
                aria-label="Save driver name"
              >
                <Check className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-5">
              <div className="flex justify-between text-xs mb-1.5">
                <span className="text-slate-400">Driver Level {level.level}</span>
                <span className="font-mono-num text-white">
                  {level.currentXp} / {level.nextLevelXp} XP
                </span>
              </div>
              <div className="h-2 bg-white/10 rounded-full overflow-hidden">
                <div className="h-full bg-[#38bdf8]" style={{ width: `${level.pct}%` }} />
              </div>
            </div>
          </div>

          <div className="p-5 bg-[#0c111c] border border-white/12 rounded-lg lg:col-span-2 grid grid-cols-2 sm:grid-cols-4 gap-4">
            {[
              { label: 'Coins Balance', val: save.coins.toLocaleString() },
              { label: 'Total Earned', val: save.totalCoinsEarned.toLocaleString() },
              { label: 'Cars Owned', val: `${save.ownedCarIds.length} / ${CAR_CATALOG.length}` },
              { label: 'Races Won', val: `${save.stats.racesWon} / ${save.stats.racesCompleted}` },
              { label: 'Top Speed', val: `${Math.round(save.stats.topSpeedMph)} MPH` },
              { label: 'Total Drift', val: `${Math.round(save.stats.totalDriftM)} m` },
              { label: 'Best Drift', val: `${Math.round(save.stats.bestSingleDriftM)} m` },
              { label: 'Nitro Used', val: `${Math.floor(save.stats.nitroSeconds)} s` },
            ].map((item) => (
              <div key={item.label}>
                <div className="text-xs text-slate-400">{item.label}</div>
                <div className="font-display font-bold text-xl text-white tabular-nums mt-0.5">
                  {item.val}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Save Management Actions */}
        <section className="mt-6 p-5 bg-[#0c111c] border border-white/12 rounded-lg flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display font-bold text-sm uppercase tracking-[0.15em] text-white">
              Local Save Data
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              All coins, owned cars, story progress, and settings are saved automatically on this device.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={handleExport}
              className="flex items-center gap-2 px-4 py-2 bg-white/8 hover:bg-white/14 border border-white/15 rounded-md text-xs font-semibold text-white cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export JSON</span>
            </button>

            <input
              ref={fileRef}
              type="file"
              accept="application/json"
              className="hidden"
              onChange={(e) => {
                handleImportFile(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            <button
              onClick={() => fileRef.current?.click()}
              className="flex items-center gap-2 px-4 py-2 bg-white/8 hover:bg-white/14 border border-white/15 rounded-md text-xs font-semibold text-white cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Import JSON</span>
            </button>

            {!confirmReset ? (
              <button
                onClick={() => setConfirmReset(true)}
                className="flex items-center gap-2 px-4 py-2 bg-red-500/12 hover:bg-red-500/22 border border-red-500/35 rounded-md text-xs font-semibold text-red-300 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Reset Data</span>
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    onResetSave();
                    setConfirmReset(false);
                    setNameInput('Driver 01');
                    showStatus('Save data reset to default.');
                  }}
                  className="px-4 py-2 bg-red-600 hover:bg-red-500 rounded-md text-xs font-bold text-white cursor-pointer"
                >
                  Confirm Reset
                </button>
                <button
                  onClick={() => setConfirmReset(false)}
                  className="px-3 py-2 bg-white/10 rounded-md text-xs text-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </section>

        {/* Recent Race History Table */}
        <section className="mt-6 p-5 bg-[#0c111c] border border-white/12 rounded-lg">
          <h2 className="font-display font-bold text-sm uppercase tracking-[0.15em] text-white mb-4">
            Recent Race History
          </h2>

          {save.history.length === 0 ? (
            <p className="text-sm text-slate-400 py-6 text-center">
              No races recorded yet. Hit Play to log your first finish.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="text-slate-400 border-b border-white/10">
                    <th className="pb-2.5 pr-4 font-medium">Mode</th>
                    <th className="pb-2.5 pr-4 font-medium">Track</th>
                    <th className="pb-2.5 pr-4 font-medium">Car</th>
                    <th className="pb-2.5 pr-4 font-medium">Place</th>
                    <th className="pb-2.5 pr-4 font-medium">Time</th>
                    <th className="pb-2.5 pr-4 font-medium">Best Drift</th>
                    <th className="pb-2.5 font-medium text-right">Coins</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5 font-mono-num">
                  {save.history.map((h) => (
                    <tr key={h.id} className="text-slate-200">
                      <td className="py-2.5 pr-4 font-sans text-slate-300">{h.mode}</td>
                      <td className="py-2.5 pr-4 font-sans text-white">{h.trackName}</td>
                      <td className="py-2.5 pr-4 font-sans text-slate-300">{h.carName}</td>
                      <td className="py-2.5 pr-4 text-[#ff8a42]">
                        {h.position}/{h.totalRacers}
                      </td>
                      <td className="py-2.5 pr-4">{formatTime(h.finishTimeSec)}</td>
                      <td className="py-2.5 pr-4">{h.bestDriftM}m</td>
                      <td className="py-2.5 text-right text-amber-300">
                        +{h.coinsEarned.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
