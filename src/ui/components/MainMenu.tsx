import { useState } from 'react';
import { CONTENT, type OriginId } from '../../core/content';

interface MainMenuProps {
  hasSavedGame: boolean;
  recoveredFromBackup: boolean;
  errorMessage: string | null;
  onNewGame: (name: string, originId?: OriginId) => void;
  onContinue: () => void;
}

const SELECTABLE_ORIGINS: readonly OriginId[] = ['human', 'dwarf', 'beastkin'];

export function MainMenu({
  hasSavedGame,
  recoveredFromBackup,
  errorMessage,
  onNewGame,
  onContinue,
}: MainMenuProps) {
  const [name, setName] = useState('');
  const [originId, setOriginId] = useState<OriginId>('human');

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    onNewGame(name, originId);
  };

  return (
    <section className="card menu-card">
      <div className="menu-hero">
        <img src="/images/slimekai-192.png" alt="" width={128} height={128} />
        <h1>MindsIsekai</h1>
        <p className="subtitle">A fantasy life &amp; idle RPG prototype</p>
      </div>

      {recoveredFromBackup && (
        <div role="status" className="banner banner-warn">
          Primary save was corrupted and recovered from your previous valid backup.
        </div>
      )}

      {errorMessage && (
        <div role="alert" className="banner banner-error">
          {errorMessage}
        </div>
      )}

      {hasSavedGame && (
        <div className="menu-section">
          <button type="button" className="btn-primary" onClick={onContinue}>
            Continue Saved Game
          </button>
        </div>
      )}

      <form className="menu-section" onSubmit={handleSubmit}>
        <label htmlFor="character-name">Character Name</label>
        <input
          id="character-name"
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Enter hero name"
          maxLength={32}
        />
        <label htmlFor="origin-select">Origin</label>
        <select
          id="origin-select"
          value={originId}
          onChange={(e) => setOriginId(e.target.value as OriginId)}
        >
          {SELECTABLE_ORIGINS.map((id) => (
            <option key={id} value={id}>
              {CONTENT.origins[id].name}
            </option>
          ))}
        </select>
        <button type="submit" className="btn-primary">
          New Game
        </button>
      </form>
    </section>
  );
}
