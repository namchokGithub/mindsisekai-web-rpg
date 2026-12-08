import { useState } from 'react';
import { P0_DEFINITIONS } from '../../core/definitions';

interface MainMenuProps {
  hasSavedGame: boolean;
  recoveredFromBackup: boolean;
  errorMessage: string | null;
  onNewGame: (name: string) => void;
  onContinue: () => void;
}

export function MainMenu({
  hasSavedGame,
  recoveredFromBackup,
  errorMessage,
  onNewGame,
  onContinue,
}: MainMenuProps) {
  const [name, setName] = useState('');

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    onNewGame(name);
  };

  return (
    <section className="card">
      <h1>MindsIsekai — P0 Mining Prototype</h1>
      <p className="subtitle">Engine-First Single-Player Web RPG Prototype (Foreground Only)</p>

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
        <p className="meta">Fixed P0 Origin: {P0_DEFINITIONS.originName}</p>
        <button type="submit" className="btn-primary">
          New Game
        </button>
      </form>
    </section>
  );
}
