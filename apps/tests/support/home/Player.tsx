import {createContext, type ReactNode, useContext, useMemo, useState} from 'react';

import type {Album} from '../albums';

// What the music app plays, which every page shares: the album playing, if
// any, and how a page plays another.
type Player = {playing: Album | null; play: (album: Album) => void};

const PlayerContext = createContext<Player>({playing: null, play: () => {}});

export function PlayerProvider({children}: {children: ReactNode}) {
  const [playing, play] = useState<Album | null>(null);
  const player = useMemo(() => ({playing, play}), [playing]);
  return <PlayerContext.Provider value={player}>{children}</PlayerContext.Provider>;
}

export function usePlayer(): Player {
  return useContext(PlayerContext);
}
