import { RULES } from './content';
import { parseSaveEnvelopeResult, type ParsedSaveEnvelope } from './migration';
import type { SaveEnvelope } from './types';

export type ImportSaveResult =
  | {
      ok: true;
      envelope: SaveEnvelope;
      migratedFrom: ParsedSaveEnvelope['migratedFrom'];
    }
  | {
      ok: false;
      reason: string;
    };

export function exportSaveJson(envelope: SaveEnvelope): string {
  return JSON.stringify(envelope, null, 2);
}

export function parseImportedSaveJson(rawText: string): ImportSaveResult {
  if (typeof rawText !== 'string' || rawText.trim().length === 0) {
    return { ok: false, reason: 'Import file is empty.' };
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawText);
  } catch {
    return { ok: false, reason: 'Invalid JSON format.' };
  }

  if (!parsedJson || typeof parsedJson !== 'object') {
    return { ok: false, reason: 'Save payload must be a JSON object.' };
  }

  const schemaVersion = (parsedJson as { schemaVersion?: unknown }).schemaVersion;
  if (typeof schemaVersion === 'number' && schemaVersion > RULES.schemaVersion) {
    return {
      ok: false,
      reason: `Unsupported future schemaVersion ${schemaVersion} (max supported: ${RULES.schemaVersion}).`,
    };
  }

  const parsed = parseSaveEnvelopeResult(parsedJson);
  if (!parsed.ok) {
    return { ok: false, reason: `Save file failed validation: ${parsed.reason}` };
  }

  // Imported saves always pause running activities/encounters so no surprise ticks fire
  const safeEnvelope = structuredClone(parsed.envelope);
  if (safeEnvelope.state.activity.status === 'running') {
    safeEnvelope.state.activity.status = 'paused';
    safeEnvelope.state.activity.lastStopReason = 'lifecycle_paused';
  }
  if (safeEnvelope.state.encounter && safeEnvelope.state.encounter.status === 'running') {
    safeEnvelope.state.encounter.status = 'paused';
  }

  return {
    ok: true,
    envelope: safeEnvelope,
    migratedFrom: parsed.migratedFrom,
  };
}
