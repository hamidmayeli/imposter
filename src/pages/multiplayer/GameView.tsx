import type { View } from '../../multiplayer/protocol';
import ConnectScreen from './ConnectScreen';
import ImposterScreen from './ImposterScreen';
import Lobby from './Lobby';
import type { ScreenProps } from './types';

/** The game as one player sees it, on the host's phone as well as on the others. */
export default function GameView({ view, roomId, ...rest }: ScreenProps<View> & { roomId: string }) {
  if (view.phase === 'lobby') return <Lobby view={view} roomId={roomId} {...rest} />;
  if (view.game === 'imposter') return <ImposterScreen view={view} {...rest} />;
  return <ConnectScreen view={view} {...rest} />;
}
