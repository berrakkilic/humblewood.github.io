function registerInitiativeHandlers(socket, room) {
  const {
    cloneJson, deny, isDm, markSceneDirty, persistInitiative, refreshReactionForInitiativeEntry,
    upsertInitiativeEntry
  } = room;
  const { io, state } = room;

  async function save(previous) {
    const attempted = cloneJson(state.initiative);
    try {
      await persistInitiative();
      return true;
    } catch (error) {
      if (JSON.stringify(state.initiative) === JSON.stringify(attempted)) state.initiative = previous;
      console.error('Could not save initiative:', error.message);
      return false;
    }
  }

  socket.on('initiative:add', async ({ name, value, tokenId }) => {
    if (!isDm(socket)) return deny(socket, 'Only the Dungeon Master can add initiative manually.');
    const previous = cloneJson(state.initiative);
    const entry = upsertInitiativeEntry({ name, value, tokenId });
    if (!entry) return deny(socket, 'The initiative entry limit has been reached.');
    if (!await save(previous)) return;
    markSceneDirty();
    room.broadcastToRoom('initiative:update', state.initiative);
  });

  socket.on('initiative:remove', async ({ id }) => {
    if (!isDm(socket)) return deny(socket, 'Only the Dungeon Master can change turn order.');
    const previous = cloneJson(state.initiative);
    const currentId = state.initiative.entries[state.initiative.currentIndex]?.id || null;
    const index = state.initiative.entries.findIndex(entry => entry.id === id);
    if (index !== -1) {
      state.initiative.entries.splice(index, 1);
      state.initiative.currentIndex = currentId && currentId !== id
        ? state.initiative.entries.findIndex(entry => entry.id === currentId)
        : Math.min(index, state.initiative.entries.length - 1);
    }
    if (!await save(previous)) return;
    if (index !== -1) markSceneDirty();
    room.broadcastToRoom('initiative:update', state.initiative);
  });

  socket.on('initiative:next', async () => {
    if (!isDm(socket)) return deny(socket, 'Only the Dungeon Master can advance turns.');
    if (state.initiative.entries.length === 0) return;
    const previous = cloneJson(state.initiative);
    const next = state.initiative.currentIndex + 1;
    if (next >= state.initiative.entries.length) {
      state.initiative.currentIndex = 0;
      state.initiative.round += 1;
    } else {
      state.initiative.currentIndex = next;
    }
    refreshReactionForInitiativeEntry(state.initiative.entries[state.initiative.currentIndex]);
    if (!await save(previous)) return;
    markSceneDirty();
    room.broadcastToRoom('initiative:update', state.initiative);
  });

  socket.on('initiative:reset', async () => {
    if (!isDm(socket)) return deny(socket, 'Only the Dungeon Master can reset initiative.');
    const previous = cloneJson(state.initiative);
    state.initiative = { entries: [], round: 1, currentIndex: -1 };
    if (!await save(previous)) return;
    markSceneDirty();
    room.broadcastToRoom('initiative:update', state.initiative);
  });

  socket.on('initiative:edit', async ({ id, value } = {}) => {
    if (!isDm(socket)) return deny(socket, 'Only the Dungeon Master can edit initiative.');
    const entry = state.initiative.entries.find(item => item.id === String(id || ''));
    if (!entry || !Number.isFinite(Number(value))) return;
    const previous = cloneJson(state.initiative);
    entry.value = Math.max(-999, Math.min(999, Number(value)));
    if (!await save(previous)) return;
    markSceneDirty();
    room.broadcastToRoom('initiative:update', state.initiative);
  });

  socket.on('initiative:reorder', async ({ orderedIds } = {}) => {
    if (!isDm(socket)) return deny(socket, 'Only the Dungeon Master can reorder initiative.');
    if (!Array.isArray(orderedIds) || orderedIds.length !== state.initiative.entries.length) return;
    const byId = new Map(state.initiative.entries.map(entry => [entry.id, entry]));
    if (new Set(orderedIds).size !== orderedIds.length || orderedIds.some(id => !byId.has(id))) return;
    const currentId = state.initiative.entries[state.initiative.currentIndex]?.id || null;
    const previous = cloneJson(state.initiative);
    state.initiative.entries = orderedIds.map(id => byId.get(id));
    state.initiative.currentIndex = currentId
      ? state.initiative.entries.findIndex(item => item.id === currentId)
      : -1;
    if (!await save(previous)) return;
    markSceneDirty();
    room.broadcastToRoom('initiative:update', state.initiative);
  });
}

module.exports = { registerInitiativeHandlers };
