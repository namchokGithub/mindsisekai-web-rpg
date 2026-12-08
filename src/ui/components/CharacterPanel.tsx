import { P0_DEFINITIONS } from '../../core/definitions';
import type { GameState } from '../../core/types';

interface CharacterPanelProps {
  state: GameState;
}

export function CharacterPanel({ state }: CharacterPanelProps) {
  return (
    <section className="card">
      <h2>Character</h2>
      <dl className="stats-grid">
        <div>
          <dt>Name</dt>
          <dd>{state.character.name}</dd>
        </div>
        <div>
          <dt>Origin</dt>
          <dd>{P0_DEFINITIONS.originName}</dd>
        </div>
        <div>
          <dt>Character EXP</dt>
          <dd>{state.character.exp}</dd>
        </div>
        <div>
          <dt>Mining EXP</dt>
          <dd>{state.skills.mining.exp}</dd>
        </div>
      </dl>
    </section>
  );
}
