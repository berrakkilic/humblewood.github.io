function registerJukeboxHandlers(socket, room) {
  const { cloneJson, deny, io, isDm, normalizeJukebox, persistJukebox, state } = room;

  async function saveJukebox(previous, replacePlaylist = false) {
    const attempted = cloneJson(state.jukebox);
    try {
      await persistJukebox(replacePlaylist);
    } catch (error) {
      if (JSON.stringify(state.jukebox) === JSON.stringify(attempted)) state.jukebox = previous;
      console.error('Could not save jukebox state:', error.message);
      return false;
    }
    room.broadcastToRoom('jukebox:update', cloneJson(state.jukebox));
    return true;
  }

  socket.on('jukebox:setPlaylist', async playlist => {
    if (!isDm(socket)) return deny(socket, 'Only the Dungeon Master can edit the playlist.');
    if (!Array.isArray(playlist)) return deny(socket, 'The playlist must be a list of tracks.');
    const previous = cloneJson(state.jukebox);
    const normalized = normalizeJukebox({ ...state.jukebox, playlist });
    if (normalized.playlist.length !== playlist.length) {
      state.jukebox = previous;
      return deny(socket, 'The playlist contains an invalid or duplicate track.');
    }
    state.jukebox = normalized;
    await saveJukebox(previous, true);
  });

  socket.on('jukebox:play', async ({ index } = {}) => {
    if (!isDm(socket)) return deny(socket, 'Only the Dungeon Master can control playback.');
    const previous = cloneJson(state.jukebox);
    state.jukebox.currentIndex = Math.max(0, Math.min(state.jukebox.playlist.length - 1, Number(index) || 0));
    state.jukebox.isPlaying = true;
    state.jukebox.startedAt = Date.now();
    state.jukebox.seek = 0;
    await saveJukebox(previous);
  });

  socket.on('jukebox:pause', async () => {
    if (!isDm(socket)) return deny(socket, 'Only the Dungeon Master can control playback.');
    const previous = cloneJson(state.jukebox);
    state.jukebox.isPlaying = false;
    await saveJukebox(previous);
  });

  socket.on('jukebox:resume', async () => {
    if (!isDm(socket)) return deny(socket, 'Only the Dungeon Master can control playback.');
    const previous = cloneJson(state.jukebox);
    state.jukebox.isPlaying = true;
    state.jukebox.startedAt = Date.now();
    await saveJukebox(previous);
  });
}

module.exports = { registerJukeboxHandlers };
