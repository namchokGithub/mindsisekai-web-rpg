import { useState } from 'react';
import { downloadJsonFile, readTextFile } from '../../adapters/file-io';
import type { GameState } from '../../core/types';
import { lifeText } from '../labels';

interface SettingsPanelProps {
  state: GameState;
  recoveredFromBackup: boolean;
  disabled?: boolean;
  onExportSave: () => string | null;
  onImportSave: (rawText: string) => Promise<boolean>;
  onExportEventLog: () => Promise<string>;
  onToggleOfflineConsent: (enabled: boolean) => void;
}

export function SettingsPanel({
  state,
  recoveredFromBackup,
  disabled = false,
  onExportSave,
  onImportSave,
  onExportEventLog,
  onToggleOfflineConsent,
}: SettingsPanelProps) {
  const [pendingImportText, setPendingImportText] = useState<string | null>(null);
  const [importFileName, setImportFileName] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  const handleExport = () => {
    const json = onExportSave();
    if (!json) {
      setStatusNote('No committed save available to export.');
      return;
    }
    const safeName = `mindsisekai-${state.character.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-v${state.schemaVersion}-r${state.revision}.json`;
    downloadJsonFile(safeName, json);
    setStatusNote(`Exported ${safeName}`);
  };

  const handleExportEventLog = async () => {
    const jsonl = await onExportEventLog();
    if (!jsonl) {
      setStatusNote('No committed events to export yet.');
      return;
    }
    const fileName = `mindsisekai-events-${state.saveId}.jsonl`;
    downloadJsonFile(fileName, jsonl);
    setStatusNote(`Exported ${fileName}`);
  };

  const handleFileChange = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await readTextFile(file);
      setPendingImportText(text);
      setImportFileName(file.name);
      setStatusNote(`Loaded "${file.name}". Confirm below to replace your current save (backup will be kept).`);
    } catch (err) {
      setStatusNote(err instanceof Error ? err.message : 'Failed to read file.');
    }
  };

  const handleConfirmImport = async () => {
    if (!pendingImportText) return;
    const ok = await onImportSave(pendingImportText);
    if (ok) {
      setPendingImportText(null);
      setImportFileName(null);
      setStatusNote('Save imported successfully. Previous save was rotated to backup.');
    } else {
      setStatusNote('Import rejected — your current save was not modified.');
    }
  };

  return (
    <section className="card">
      <h2>Save &amp; Settings</h2>
      <p className="meta">
        Save ID: <strong>{state.saveId}</strong> · Schema: <strong>v{state.schemaVersion}</strong> ·
        Revision: <strong>#{state.revision}</strong> · Life: <strong>{lifeText(state.rebirth.lifeId)}</strong>
      </p>
      {recoveredFromBackup && (
        <p role="status" className="banner banner-warn">
          This session was recovered from your backup snapshot.
        </p>
      )}
      {statusNote && <p className="meta">{statusNote}</p>}

      <div className="subcard">
        <h3>Offline Progress</h3>
        <label>
          <input
            type="checkbox"
            checked={state.offlineConsent}
            disabled={disabled}
            onChange={(e) => onToggleOfflineConsent(e.target.checked)}
          />{' '}
          Allow Offline Progress
        </label>
        <p className="meta">
          When on, a running Repeat activity keeps progressing while the game is closed (up to 8 hours).
        </p>
      </div>

      <div className="subcard">
        <h3>Export Save (JSON)</h3>
        <div className="button-row">
          <button type="button" className="btn-primary" disabled={disabled} onClick={handleExport}>
            Download Save JSON
          </button>
        </div>
      </div>

      <div className="subcard">
        <h3>Playtest Log (JSON Lines)</h3>
        <p className="meta">Committed game events for this save, kept on this device only.</p>
        <div className="button-row">
          <button type="button" onClick={() => void handleExportEventLog()}>
            Export Playtest Log
          </button>
        </div>
      </div>

      <div className="subcard">
        <h3>Import Save (JSON)</h3>
        <p className="meta">
          Validated strictly against schema v1–v7 invariants. Invalid or future-version files are
          rejected without touching your current save.
        </p>
        <input
          type="file"
          aria-label="Import save file"
          accept="application/json,.json"
          disabled={disabled}
          onChange={(e) => void handleFileChange(e.target.files?.[0])}
        />
        {pendingImportText !== null && (
          <div className="button-row">
            <button
              type="button"
              className="btn-danger"
              disabled={disabled}
              onClick={() => void handleConfirmImport()}
            >
              Confirm Replace Save ({importFileName})
            </button>
            <button
              type="button"
              onClick={() => {
                setPendingImportText(null);
                setImportFileName(null);
                setStatusNote('Import canceled.');
              }}
            >
              Cancel
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
