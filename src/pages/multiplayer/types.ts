import type { HostSession } from '../../multiplayer/hostSession';

/** What every player can do. */
export type PlayerActions = { seen(): void; pickTeam(team: number): void; skip(): void };

/** What only the host can do. Screens get these on the host's phone alone. */
export type HostControls = Pick<HostSession,
  'setSettings' | 'nextRound' | 'begin' | 'togglePause' | 'revealSpy' | 'removePlayer'>;

export type ScreenProps<V> = { view: V; actions: PlayerActions; controls?: HostControls };
