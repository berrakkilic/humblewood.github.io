const http = require('http');
const { Server } = require('socket.io');
const { loadConfig } = require('./src/server/config');
const { createHttpApp } = require('./src/server/http-app');
const { createRoom } = require('./src/server/room');
const { registerSocketHandlers } = require('./src/server/socket');
const { createMysqlClient } = require('./src/server/mysql-client');

const config = loadConfig(__dirname);
const mysqlClient = createMysqlClient(config.mysqlUrl);
const roomRegistry = new Map();
let defaultRoom = null;
function getRoom(roomId) {
  if (roomId != null && roomId !== '') return roomRegistry.get(Number(roomId)) || null;
  return defaultRoom;
}

getRoom.createRoomForDm = async ({ name, createdBy = 1 } = {}) => {
  if (!mysqlClient) throw new Error('Creating rooms requires the MySQL runtime.');
  const safeName = String(name || '').trim().slice(0, 255);
  if (!safeName) throw new Error('Enter a name for the new room.');
  const connection = await mysqlClient.pool.getConnection();
  let roomId;
  try {
    await connection.beginTransaction();
    const jukeboxState = JSON.stringify({ currentIndex: -1, isPlaying: false, startedAt: 0, seek: 0 });
    const [roomResult] = await connection.execute(
      `INSERT INTO rooms (name,created_by,jukebox_state,settings_version,settings)
       VALUES (?,?,?,1,?)`,
      [safeName, Number(createdBy) || 1, jukeboxState, JSON.stringify({})]
    );
    roomId = Number(roomResult.insertId);
    const [sceneResult] = await connection.execute(
      `INSERT INTO scenes (room_id,name,grid_size,grid_offset_x,grid_offset_y,grid_visible,grid_color,
         snap_to_grid,fit_tokens_to_grid,time_of_day,player_doodling_enabled,show_token_labels_to_players,
         fog_enabled,fog_shapes,doodle_paths,doodle_corner_paths,created_by,legacy_key)
       VALUES (?, 'The Clearing',50,0,0,FALSE,'#3a2e25',TRUE,TRUE,'morning',FALSE,TRUE,
         TRUE,JSON_ARRAY(),JSON_ARRAY(),JSON_ARRAY(),?,'live')`,
      [roomId, Number(createdBy) || 1]
    );
    const sceneId = Number(sceneResult.insertId);
    await connection.execute('UPDATE rooms SET current_scene_id=? WHERE id=?', [sceneId, roomId]);
    await connection.execute(
      'INSERT INTO initiative_states (scene_id,round_number,current_index,entries) VALUES (?,1,-1,JSON_ARRAY())',
      [sceneId]
    );
    await connection.execute(
      "INSERT INTO room_users (room_id,user_id,role) VALUES (?,?,'GM')",
      [roomId, Number(createdBy) || 1]
    );
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }

  const namespace = io.of(`/room/${roomId}`);
  const room = createRoom({
    dataDir: config.dataDir,
    uploadDir: config.uploadDir,
    dmPin: config.dmPin,
    io: namespace,
    mysqlPool: mysqlClient.pool,
    roomId
  });
  room.mysqlReady = mysqlClient.ready;
  try {
    await room.ready;
    roomRegistry.set(roomId, room);
    registerSocketHandlers(namespace, room);
    return { id: roomId, name: safeName };
  } catch (error) {
    await room.close().catch(() => {});
    await mysqlClient.pool.execute('DELETE FROM rooms WHERE id=?', [roomId]).catch(() => {});
    throw error;
  }
};

const app = createHttpApp(config, getRoom);
const server = http.createServer(app);
const io = new Server(server);
let shuttingDown = false;

async function initializeRooms() {
  if (!mysqlClient) {
    defaultRoom = createRoom({
      dataDir: config.dataDir,
      uploadDir: config.uploadDir,
      dmPin: config.dmPin,
      io
    });
    defaultRoom.mysqlReady = Promise.resolve();
    registerSocketHandlers(io, defaultRoom);
    await defaultRoom.ready;
    return;
  }

  await mysqlClient.ready;
  const [rows] = await mysqlClient.pool.execute(
    `SELECT id FROM rooms
     ORDER BY CASE WHEN JSON_UNQUOTE(JSON_EXTRACT(settings,'$.sourceVersion'))='1' THEN 0 ELSE 1 END,id`
  );
  if (!rows.length) throw new Error('No MySQL rooms exist. Run the migration import before starting the app.');

  for (const row of rows) {
    const roomId = Number(row.id);
    const namespace = io.of(`/room/${roomId}`);
    const room = createRoom({
      dataDir: config.dataDir,
      uploadDir: config.uploadDir,
      dmPin: config.dmPin,
      io: namespace,
      mysqlPool: mysqlClient.pool,
      roomId
    });
    room.mysqlReady = mysqlClient.ready;
    await room.ready;
    roomRegistry.set(roomId, room);
    registerSocketHandlers(namespace, room);
    if (!defaultRoom) defaultRoom = room;
  }
}

Promise.resolve().then(initializeRooms).then(() => {
  server.listen(config.port, () => {
    console.log(`Humblewood Table running at http://localhost:${config.port}`);
  });
}).catch(error => {
  console.error('Failed to initialize database:', error);
  process.exit(1);
});

async function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  io.close();
  await Promise.allSettled([...roomRegistry.values(), ...(defaultRoom && !mysqlClient ? [defaultRoom] : [])].map(room => room.close()));
  if (mysqlClient) await mysqlClient.close();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 3000).unref();
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
