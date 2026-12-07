function registerLibraryHandlers(socket, room) {
  const {
    clearLibraryBroadcast,
    cleanLibraryFile,
    cleanLibraryFolder,
    deny,
    emitLibraryBroadcast,
    emitLibraryUpdate,
    emitPuzzleState,
    updatePuzzleState,
    isDm,
    normalizeLibrary,
    persistLibrary,
    removeLibraryFileAsset,
    scheduleLibraryBroadcastExpiry,
    state,
    STATE_LIMITS
  } = room;

  function requireDm() {
    if (isDm(socket)) return true;
    deny(socket, 'Only the Dungeon Master can manage the library.');
    return false;
  }

  async function saveLibrary() {
    try {
      await persistLibrary();
      return true;
    } catch (error) {
      console.error('Could not save library:', error.message);
      deny(socket, 'The library could not be saved right now. Please try again.');
      return false;
    }
  }

  socket.on('library:folder:create', async (requested = {}) => {
    if (!requireDm()) return;
    normalizeLibrary(state.library);
    const name = String(requested.name || '').trim().replace(/\s+/g, ' ').slice(0, 80);
    if (!name) return deny(socket, 'Give the folder a name first.');
    const parentId = String(requested.parentId || '').trim().slice(0, 120) || null;
    if (parentId && !state.library.folders.some(folder => folder.id === parentId)) {
      return deny(socket, 'That parent folder no longer exists.');
    }
    if (state.library.folders.some(folder => folder.parentId === parentId && folder.name.toLowerCase() === name.toLowerCase())) {
      return deny(socket, 'A folder with that name already exists here.');
    }
    if (state.library.folders.length >= STATE_LIMITS.libraryFolders) {
      return deny(socket, 'The library folder limit has been reached.');
    }
    const folder = cleanLibraryFolder({
      id: `folder_${Date.now()}${Math.random().toString(36).slice(2, 7)}`,
      name,
      parentId,
      createdAt: Date.now()
    });
    state.library.folders.push(folder);
    if (!(await saveLibrary())) return;
    emitLibraryUpdate();
  });

  socket.on('library:folder:rename', async (requested = {}) => {
    if (!requireDm()) return;
    const folder = state.library.folders.find(entry => entry.id === String(requested.id || ''));
    if (!folder) return deny(socket, 'That folder no longer exists.');
    const name = String(requested.name || '').trim().replace(/\s+/g, ' ').slice(0, 80);
    if (!name) return deny(socket, 'Give the folder a name first.');
    if (state.library.folders.some(entry => entry.id !== folder.id && entry.parentId === folder.parentId && entry.name.toLowerCase() === name.toLowerCase())) {
      return deny(socket, 'A folder with that name already exists here.');
    }
    folder.name = name;
    if (!(await saveLibrary())) return;
    emitLibraryUpdate();
  });

  socket.on('library:folder:delete', async (requested = {}) => {
    if (!requireDm()) return;
    const folder = state.library.folders.find(entry => entry.id === String(requested.id || ''));
    if (!folder) return deny(socket, 'That folder no longer exists.');
    const parentId = folder.parentId || null;
    state.library.folders.forEach(entry => {
      if (entry.parentId === folder.id) entry.parentId = parentId;
    });
    state.library.files.forEach(file => {
      if (file.folderId === folder.id) file.folderId = parentId;
    });
    state.library.folders = state.library.folders.filter(entry => entry.id !== folder.id);
    if (!(await saveLibrary())) return;
    emitLibraryUpdate();
  });

  socket.on('library:file:add', async (requested = {}) => {
    if (!requireDm()) return;
    normalizeLibrary(state.library);
    const folderId = String(requested.folderId || '').trim().slice(0, 120) || null;
    if (folderId && !state.library.folders.some(folder => folder.id === folderId)) {
      return deny(socket, 'That destination folder no longer exists.');
    }
    const file = cleanLibraryFile({
      id: `file_${Date.now()}${Math.random().toString(36).slice(2, 7)}`,
      name: requested.name,
      url: requested.url,
      mimeType: requested.mimeType,
      size: requested.size,
      folderId,
      createdAt: Date.now()
    });
    if (!file) return deny(socket, 'That upload is not a supported library file.');
    if (state.library.files.length >= STATE_LIMITS.libraryFiles) {
      return deny(socket, 'The library file limit has been reached.');
    }
    state.library.files.push(file);
    if (!(await saveLibrary())) return;
    emitLibraryUpdate();
  });

  socket.on('library:file:rename', async (requested = {}) => {
    if (!requireDm()) return;
    const file = state.library.files.find(entry => entry.id === String(requested.id || ''));
    if (!file) return deny(socket, 'That file no longer exists.');
    const name = String(requested.name || '').trim().replace(/\s+/g, ' ').slice(0, 160);
    if (!name) return deny(socket, 'Give the file a name first.');
    file.name = name;
    if (!(await saveLibrary())) return;
    emitLibraryUpdate();
  });

  socket.on('library:file:move', async (requested = {}) => {
    if (!requireDm()) return;
    const file = state.library.files.find(entry => entry.id === String(requested.id || ''));
    if (!file) return deny(socket, 'That file no longer exists.');
    const folderId = String(requested.folderId || '').trim().slice(0, 120) || null;
    if (folderId && !state.library.folders.some(folder => folder.id === folderId)) {
      return deny(socket, 'That destination folder no longer exists.');
    }
    file.folderId = folderId;
    if (!(await saveLibrary())) return;
    emitLibraryUpdate();
  });

  socket.on('library:file:delete', async (requested = {}) => {
    if (!requireDm()) return;
    const index = state.library.files.findIndex(entry => entry.id === String(requested.id || ''));
    if (index === -1) return deny(socket, 'That file no longer exists.');
    const [file] = state.library.files.splice(index, 1);
    if (state.library.broadcast?.fileId === file.id) await clearLibraryBroadcast(false);
    if (!state.library.files.some(entry => entry.url === file.url)) removeLibraryFileAsset(file);
    if (!(await saveLibrary())) return;
    emitLibraryUpdate();
  });

  socket.on('library:broadcast', async (requested = {}) => {
    if (!requireDm()) return;
    const file = state.library.files.find(entry => entry.id === String(requested.fileId || ''));
    if (!file) return deny(socket, 'That library file no longer exists.');
    const requestedDuration = Number(requested.duration);
    const duration = Number.isFinite(requestedDuration)
      ? Math.max(0, Math.min(3600, Math.round(requestedDuration)))
      : 0;
    const startedAt = Date.now();
    state.library.broadcast = {
      fileId: file.id,
      startedAt,
      expiresAt: duration ? startedAt + duration * 1000 : 0
    };
    if (!(await saveLibrary())) return;
    scheduleLibraryBroadcastExpiry();
    emitLibraryBroadcast();
    emitPuzzleState(file.id);
  });

  socket.on('library:broadcast:clear', async () => {
    if (!requireDm()) return;
    try {
      await clearLibraryBroadcast();
    } catch (error) {
      console.error('Could not clear library broadcast:', error.message);
      deny(socket, 'The shared library file could not be cleared right now.');
    }
  });

  socket.on('puzzle:request', () => {
    if (!socket.data?.identified) return deny(socket, 'Identify this session before changing a puzzle.');
    const fileId = state.library?.broadcast?.fileId;
    if (fileId) emitPuzzleState(fileId, socket);
  });

  socket.on('puzzle:update', async (requested = {}) => {
    if (!socket.data?.identified) return deny(socket, 'Identify this session before changing a puzzle.');
    const active = state.library?.broadcast;
    if (!active?.fileId) return deny(socket, 'No shared puzzle is active.');
    const requestedFileId = String(requested.fileId || '').trim();
    if (requestedFileId && requestedFileId !== active.fileId) {
      return deny(socket, 'That puzzle is not currently shared.');
    }
    try {
      if (!(await updatePuzzleState(active.fileId, requested.state))) {
        return deny(socket, 'The puzzle state could not be synchronized.');
      }
    } catch (error) {
      console.error('Could not save puzzle state:', error.message);
      deny(socket, 'The puzzle state could not be saved right now. Please try again.');
    }
  });
}

module.exports = { registerLibraryHandlers };
