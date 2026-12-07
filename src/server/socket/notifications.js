function registerNotificationHandlers(socket, room) {
  const { cleanNotification, deny, emitNotifications, isDm, persistNotifications, state } = room;

  async function addNotification(notification) {
    const cleaned = cleanNotification({
      ...notification,
      id: `notification_${Date.now()}${Math.random().toString(36).slice(2, 8)}`,
      createdAt: Date.now(),
      read: false
    });
    if (!cleaned) return null;
    state.notifications.unshift(cleaned);
    state.notifications = state.notifications.slice(0, 100);
    try {
      await persistNotifications();
    } catch (error) {
      console.error('Could not save notification:', error.message);
      return null;
    }
    emitNotifications();
    return cleaned;
  }

  socket.on('safety:request', async () => {
    if (!socket.data.identified || isDm(socket)) return deny(socket, 'Only players can send a safety request.');
    const now = Date.now();
    if (now - Number(socket.data.lastSafetyRequest || 0) < 15000) {
      return socket.emit('safety:submitted', { cooldown: true, breakMinutes: 15 });
    }
    const notification = await addNotification({ type: 'safety', anonymous: true });
    if (!notification) return;
    socket.data.lastSafetyRequest = now;
    socket.emit('safety:submitted', { cooldown: true, breakMinutes: 15 });
  });

  socket.on('question:submit', async (requested = {}) => {
    if (!socket.data.identified || isDm(socket)) return deny(socket, 'Only players can send a question to the DM.');
    const question = String(requested.question || '').trim().slice(0, 1200);
    if (!question) return deny(socket, 'Write a question before sending it.');
    const now = Date.now();
    if (now - Number(socket.data.lastQuestionSubmission || 0) < 3000) {
      return deny(socket, 'Please wait a moment before sending another question.');
    }
    const anonymous = !!requested.anonymous;
    const notification = await addNotification({
      type: 'question',
      anonymous,
      senderName: anonymous ? null : socket.data.name,
      question
    });
    if (!notification) return;
    socket.data.lastQuestionSubmission = now;
    socket.emit('question:submitted');
  });

  socket.on('notifications:markRead', async ({ id } = {}) => {
    if (!isDm(socket)) return deny(socket, 'Only the Dungeon Master can manage notifications.');
    const notification = state.notifications.find(entry => entry.id === String(id || ''));
    if (!notification) return;
    notification.read = true;
    try { await persistNotifications(); } catch (error) {
      console.error('Could not update notification:', error.message);
      return;
    }
    emitNotifications();
  });

  socket.on('notifications:markAllRead', async () => {
    if (!isDm(socket)) return deny(socket, 'Only the Dungeon Master can manage notifications.');
    state.notifications.forEach(notification => { notification.read = true; });
    try { await persistNotifications(); } catch (error) {
      console.error('Could not update notifications:', error.message);
      return;
    }
    emitNotifications();
  });

  socket.on('notifications:clear', async ({ id } = {}) => {
    if (!isDm(socket)) return deny(socket, 'Only the Dungeon Master can manage notifications.');
    const notificationId = String(id || '');
    state.notifications = state.notifications.filter(notification => notification.id !== notificationId);
    try { await persistNotifications(); } catch (error) {
      console.error('Could not remove notification:', error.message);
      return;
    }
    emitNotifications();
  });

  socket.on('notifications:clearAll', async () => {
    if (!isDm(socket)) return deny(socket, 'Only the Dungeon Master can manage notifications.');
    state.notifications = [];
    try { await persistNotifications(); } catch (error) {
      console.error('Could not clear notifications:', error.message);
      return;
    }
    emitNotifications();
  });
}

module.exports = { registerNotificationHandlers };
