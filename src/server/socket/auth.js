const AUTH_COOKIE_NAME = 'humblewood_session';

function cookieValue(header, name) {
  const prefix = `${name}=`;
  const part = String(header || '').split(';').map(value => value.trim()).find(value => value.startsWith(prefix));
  if (!part) return '';
  try {
    return decodeURIComponent(part.slice(prefix.length));
  } catch {
    return '';
  }
}

function registerAuthHandlers(socket, room) {
  const {
    authSessionIdentity, authenticateIdentity, createPlayerInvite, deny, emitOnlineUsers, isDm,
    listPlayerAccounts, makePasswordRecord, normalizeUsername, publicStateFor,
    resetPlayerPassword, validPassword
  } = room;

  const authAttemptsByAddress = room.authAttemptsByAddress || new Map();
  room.authAttemptsByAddress = authAttemptsByAddress;
  socket.data.authAttempts = 0;
  const authWindowMs = 10 * 60 * 1000;
  const authAttemptLimit = 12;

  function authAddress() {
    return String(socket.handshake?.address || socket.request?.socket?.remoteAddress || 'unknown');
  }

  function tooManyAddressAttempts() {
    const cutoff = Date.now() - authWindowMs;
    for (const [address, attempts] of authAttemptsByAddress) {
      const recent = attempts.filter(time => time > cutoff);
      if (recent.length) authAttemptsByAddress.set(address, recent);
      else authAttemptsByAddress.delete(address);
    }
    return (authAttemptsByAddress.get(authAddress()) || []).length >= authAttemptLimit;
  }

  function recordAddressFailure() {
    const address = authAddress();
    authAttemptsByAddress.set(address, [
      ...(authAttemptsByAddress.get(address) || []),
      Date.now()
    ].slice(-authAttemptLimit));
  }

  function clearAddressFailures() {
    authAttemptsByAddress.delete(authAddress());
  }

  const rejectIdentity = message => {
    socket.data.authAttempts += 1;
    socket.emit('identify:result', { ok: false, message });
    if (socket.data.authAttempts >= 10) setTimeout(() => socket.disconnect(true), 150);
  };

  const completeIdentity = async (identity, restored = false) => {
    await room.joinRoomChannel(socket);
    socket.data.role = identity.role;
    socket.data.name = identity.name;
    socket.data.username = identity.username || null;
    socket.data.userId = identity.userId || null;
    socket.data.identified = true;
    socket.data.authAttempts = 0;
    socket.emit('identify:result', {
      ok: true,
      role: identity.role,
      name: identity.name,
      username: identity.username || null,
      roomId: identity.roomId || room.roomId,
      restored
    });
    socket.emit('state:full', publicStateFor(socket));
    room.broadcastToRoom('presence', { role: identity.role, name: identity.name, connected: true });
    emitOnlineUsers();
  };

  // Kept for older clients and automated tests. The browser UI uses the HTTP
  // session endpoint so the credential never has to be stored in JavaScript.
  socket.on('identify', async (payload = {}) => {
    if (tooManyAddressAttempts()) {
      return rejectIdentity('Too many sign-in attempts. Please wait a few minutes.');
    }
    try {
      const result = await authenticateIdentity(payload);
      if (!result.ok) {
        recordAddressFailure();
        return rejectIdentity(result.message);
      }
      clearAddressFailures();
      await completeIdentity(result, false);
    } catch (error) {
      console.error('Account sign-in failed:', error.message);
      rejectIdentity('The account could not be checked right now. Please try again.');
    }
  });

  socket.on('session:resume', async () => {
    if (socket.data.identified) return;
    try {
      const token = cookieValue(socket.request?.headers?.cookie, AUTH_COOKIE_NAME);
      const identity = token ? await authSessionIdentity(token) : null;
      if (!identity) return socket.emit('session:result', { ok: false });
      await completeIdentity(identity, true);
      socket.emit('session:result', { ok: true });
    } catch (error) {
      console.error('Session restore failed:', error.message);
      socket.emit('session:result', { ok: false });
    }
  });

  socket.on('accounts:list', async () => {
    if (!isDm(socket)) return deny(socket, 'Only the Dungeon Master can view player accounts.');
    try {
      socket.emit('accounts:update', await listPlayerAccounts());
    } catch (error) {
      console.error('Could not list accounts:', error.message);
      deny(socket, 'Player accounts could not be loaded right now.');
    }
  });

  socket.on('room:invite:create', async () => {
    if (!isDm(socket)) return deny(socket, 'Only the Dungeon Master can create player invitations.');
    try {
      const invite = await createPlayerInvite(socket.data.userId || 1);
      socket.emit('room:invite:created', invite);
    } catch (error) {
      console.error('Could not create player invitation:', error.message);
      deny(socket, 'A player invitation could not be created right now.');
    }
  });

  socket.on('account:resetPassword', async ({ username: requestedUsername, password } = {}) => {
    if (!isDm(socket)) return deny(socket, 'Only the Dungeon Master can reset player passwords.');
    const username = normalizeUsername(requestedUsername);
    if (!validPassword(password)) return deny(socket, 'The new password must be between 8 and 128 characters.');
    try {
      const passwordRecord = await makePasswordRecord(password);
      if (!(await resetPlayerPassword(username, passwordRecord))) {
        return deny(socket, 'No player account uses that username.');
      }
      socket.emit('account:passwordReset', { username });
    } catch (error) {
      console.error('Could not reset account password:', error.message);
      deny(socket, 'That password could not be reset right now.');
    }
  });
}

module.exports = { AUTH_COOKIE_NAME, cookieValue, registerAuthHandlers };
