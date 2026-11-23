-- Humblewood MySQL schema, initial migration.
-- Requires MySQL 8.0.16+ (enforced CHECK constraints and MySQL JSON columns).
-- All timestamps are UTC. The application supplies JSON version numbers.

SET NAMES utf8mb4;
SET time_zone = '+00:00';

CREATE TABLE users (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(255) NOT NULL,
  display_name VARCHAR(255) NOT NULL,
  password_hash VARCHAR(255) NULL,
  password_salt VARCHAR(255) NULL,
  is_system BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_users_username (username),
  CHECK ((password_hash IS NULL) = (password_salt IS NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE sessions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  token_hash CHAR(64) NOT NULL,
  role ENUM('player','dm') NOT NULL,
  credential_hash VARCHAR(255) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at TIMESTAMP NOT NULL,
  UNIQUE KEY uq_sessions_token_hash (token_hash),
  KEY ix_sessions_user_expiry (user_id, expires_at),
  CONSTRAINT fk_sessions_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO users (id, username, display_name, is_system)
VALUES (1, '__dm__', 'The DM', TRUE);

CREATE TABLE rooms (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  image VARCHAR(512) NULL,
  description LONGTEXT NULL,
  banner_text VARCHAR(255) NULL,
  created_by BIGINT UNSIGNED NULL,
  current_scene_id BIGINT UNSIGNED NULL,
  active_jukebox_song_id BIGINT UNSIGNED NULL,
  jukebox_state JSON NOT NULL,
  settings_version INT UNSIGNED NOT NULL DEFAULT 1,
  settings JSON NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY ix_rooms_creator (created_by),
  CONSTRAINT fk_rooms_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE room_users (
  room_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  role ENUM('PLAYER','GM') NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (room_id, user_id),
  KEY ix_room_users_user (user_id, room_id),
  CONSTRAINT fk_room_users_room FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE,
  CONSTRAINT fk_room_users_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE room_invites (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  room_id BIGINT UNSIGNED NOT NULL,
  token_hash CHAR(64) NOT NULL,
  role ENUM('PLAYER','GM') NOT NULL DEFAULT 'PLAYER',
  created_by BIGINT UNSIGNED NULL,
  expires_at TIMESTAMP NULL,
  max_uses INT UNSIGNED NULL,
  use_count INT UNSIGNED NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_room_invites_token_hash (token_hash),
  CONSTRAINT fk_room_invites_room FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE,
  CONSTRAINT fk_room_invites_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE statblocks (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  room_id BIGINT UNSIGNED NOT NULL,
  is_player BOOLEAN NOT NULL DEFAULT FALSE,
  name VARCHAR(255) NOT NULL,
  image VARCHAR(512) NULL,
  alignment VARCHAR(127) NULL,
  size ENUM('Tiny','Small','Medium','Large','Huge','Gargantuan') NOT NULL DEFAULT 'Medium',
  type VARCHAR(127) NULL,
  subtype VARCHAR(127) NULL,
  challenge VARCHAR(32) NULL,
  background LONGTEXT NULL,
  inspirations INT NOT NULL DEFAULT 0,
  hp VARCHAR(64) NOT NULL DEFAULT '0',
  current_hp INT NOT NULL DEFAULT 0,
  temporary_hp INT NOT NULL DEFAULT 0,
  ac INT NULL,
  exhaustion INT NOT NULL DEFAULT 0,
  speed JSON NULL,
  senses JSON NULL,
  languages JSON NULL,
  armor_proficiencies JSON NULL,
  weapon_proficiencies JSON NULL,
  other_proficiencies JSON NULL,
  str INT NOT NULL DEFAULT 10,
  dex INT NOT NULL DEFAULT 10,
  con INT NOT NULL DEFAULT 10,
  int_score INT NOT NULL DEFAULT 10,
  wis INT NOT NULL DEFAULT 10,
  cha INT NOT NULL DEFAULT 10,
  death_saves_failed INT NOT NULL DEFAULT 0,
  death_saves_success INT NOT NULL DEFAULT 0,
  platinum_pieces INT NOT NULL DEFAULT 0,
  gold_pieces INT NOT NULL DEFAULT 0,
  electrum_pieces INT NOT NULL DEFAULT 0,
  silver_pieces INT NOT NULL DEFAULT 0,
  copper_pieces INT NOT NULL DEFAULT 0,
  treasure LONGTEXT NULL,
  faith LONGTEXT NULL,
  trait LONGTEXT NULL,
  ideal LONGTEXT NULL,
  bond LONGTEXT NULL,
  flaw LONGTEXT NULL,
  age INT NULL,
  height VARCHAR(255) NULL,
  weight VARCHAR(255) NULL,
  eyes VARCHAR(255) NULL,
  details LONGTEXT NULL,
  appearance LONGTEXT NULL,
  connections LONGTEXT NULL,
  backstory LONGTEXT NULL,
  pronouns VARCHAR(60) NOT NULL DEFAULT '',
  level TINYINT UNSIGNED NULL,
  initiative_modifier SMALLINT NULL,
  sheet_fields JSON NULL,
  reactions JSON NOT NULL,
  combat_state JSON NOT NULL,
  legacy_data JSON NULL,
  user_id BIGINT UNSIGNED NULL,
  created_by BIGINT UNSIGNED NULL,
  legacy_key VARCHAR(140) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_statblocks_room_legacy (room_id, legacy_key),
  UNIQUE KEY uq_statblocks_room_id (room_id, id),
  KEY ix_statblocks_owner (room_id, user_id),
  KEY ix_statblocks_creator (created_by),
  CONSTRAINT fk_statblocks_room FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE,
  CONSTRAINT fk_statblocks_owner FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_statblocks_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE skills (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  ability ENUM('STR','DEX','CON','INT','WIS','CHA') NOT NULL,
  UNIQUE KEY uq_skills_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE saving_throws (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  ability ENUM('STR','DEX','CON','INT','WIS','CHA') NOT NULL,
  UNIQUE KEY uq_saving_throws_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE statblock_skills (
  statblock_id BIGINT UNSIGNED NOT NULL,
  skill_id BIGINT UNSIGNED NOT NULL,
  proficiency ENUM('NONE','PROFICIENT','EXPERT') NOT NULL DEFAULT 'NONE',
  PRIMARY KEY (statblock_id, skill_id),
  CONSTRAINT fk_statblock_skills_statblock FOREIGN KEY (statblock_id) REFERENCES statblocks(id) ON DELETE CASCADE,
  CONSTRAINT fk_statblock_skills_skill FOREIGN KEY (skill_id) REFERENCES skills(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE statblock_saving_throws (
  statblock_id BIGINT UNSIGNED NOT NULL,
  saving_throw_id BIGINT UNSIGNED NOT NULL,
  proficiency ENUM('NONE','PROFICIENT','EXPERT') NOT NULL DEFAULT 'NONE',
  PRIMARY KEY (statblock_id, saving_throw_id),
  CONSTRAINT fk_statblock_saves_statblock FOREIGN KEY (statblock_id) REFERENCES statblocks(id) ON DELETE CASCADE,
  CONSTRAINT fk_statblock_saves_save FOREIGN KEY (saving_throw_id) REFERENCES saving_throws(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE character_classes (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  room_id BIGINT UNSIGNED NULL,
  name VARCHAR(255) NOT NULL,
  description LONGTEXT NOT NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY ix_character_classes_room (room_id),
  CONSTRAINT fk_character_classes_room FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE,
  CONSTRAINT fk_character_classes_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE subclasses (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  class_id BIGINT UNSIGNED NOT NULL,
  name VARCHAR(255) NOT NULL,
  description LONGTEXT NOT NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_subclasses_class FOREIGN KEY (class_id) REFERENCES character_classes(id) ON DELETE CASCADE,
  CONSTRAINT fk_subclasses_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE statblock_character_classes (
  statblock_id BIGINT UNSIGNED NOT NULL,
  character_class_id BIGINT UNSIGNED NOT NULL,
  subclass_id BIGINT UNSIGNED NULL,
  level TINYINT UNSIGNED NOT NULL DEFAULT 1,
  PRIMARY KEY (statblock_id, character_class_id),
  CONSTRAINT fk_sb_classes_statblock FOREIGN KEY (statblock_id) REFERENCES statblocks(id) ON DELETE CASCADE,
  CONSTRAINT fk_sb_classes_class FOREIGN KEY (character_class_id) REFERENCES character_classes(id) ON DELETE RESTRICT,
  CONSTRAINT fk_sb_classes_subclass FOREIGN KEY (subclass_id) REFERENCES subclasses(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE damage_types (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(255) NOT NULL UNIQUE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE conditions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(255) NOT NULL UNIQUE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE actions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  description LONGTEXT NULL,
  action_type ENUM('MELEE','RANGED','SPELL','OTHER') NOT NULL DEFAULT 'OTHER',
  attack_bonus VARCHAR(255) NULL,
  damage VARCHAR(255) NULL,
  damage_type_id BIGINT UNSIGNED NULL,
  visibility ENUM('PRIVATE','ROOM','GLOBAL') NOT NULL DEFAULT 'PRIVATE',
  room_id BIGINT UNSIGNED NULL,
  created_by BIGINT UNSIGNED NULL,
  legacy_data JSON NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY ix_actions_visibility_room (visibility, room_id),
  KEY ix_actions_creator (created_by),
  CONSTRAINT fk_actions_damage FOREIGN KEY (damage_type_id) REFERENCES damage_types(id) ON DELETE SET NULL,
  CONSTRAINT fk_actions_room FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE,
  CONSTRAINT fk_actions_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
  CHECK ((visibility = 'ROOM' AND room_id IS NOT NULL) OR (visibility <> 'ROOM' AND room_id IS NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE statblock_actions (
  statblock_id BIGINT UNSIGNED NOT NULL,
  action_id BIGINT UNSIGNED NOT NULL,
  ordering INT NOT NULL DEFAULT 0,
  overrides JSON NULL,
  PRIMARY KEY (statblock_id, action_id),
  CONSTRAINT fk_statblock_actions_statblock FOREIGN KEY (statblock_id) REFERENCES statblocks(id) ON DELETE CASCADE,
  CONSTRAINT fk_statblock_actions_action FOREIGN KEY (action_id) REFERENCES actions(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE abilities (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  statblock_id BIGINT UNSIGNED NOT NULL,
  name VARCHAR(255) NOT NULL,
  description LONGTEXT NULL,
  ordering INT NOT NULL DEFAULT 0,
  resets_on ENUM('SHORT_REST','LONG_REST','MANUAL') NULL,
  max_charges INT NULL,
  charges_used INT NULL,
  created_by BIGINT UNSIGNED NULL,
  legacy_key VARCHAR(140) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_abilities_legacy (statblock_id, legacy_key),
  CONSTRAINT fk_abilities_statblock FOREIGN KEY (statblock_id) REFERENCES statblocks(id) ON DELETE CASCADE,
  CONSTRAINT fk_abilities_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE spellcasting_details (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  statblock_id BIGINT UNSIGNED NOT NULL,
  spellcasting_class VARCHAR(255) NOT NULL,
  spellcasting_ability ENUM('STR','DEX','CON','INT','WIS','CHA') NULL,
  save_dc INT NULL,
  attack_bonus INT NULL,
  preparation_limit INT NULL,
  slots_available JSON NOT NULL,
  slots_used JSON NOT NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY ix_spellcasting_statblock (statblock_id),
  CONSTRAINT fk_spellcasting_statblock FOREIGN KEY (statblock_id) REFERENCES statblocks(id) ON DELETE CASCADE,
  CONSTRAINT fk_spellcasting_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE spells (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  spellcasting_detail_id BIGINT UNSIGNED NOT NULL,
  name VARCHAR(255) NOT NULL,
  spell_level TINYINT UNSIGNED NOT NULL,
  school VARCHAR(255) NULL,
  range_text VARCHAR(127) NULL,
  casting_time VARCHAR(255) NULL,
  duration VARCHAR(255) NULL,
  attack VARCHAR(255) NULL,
  healing VARCHAR(255) NULL,
  damage VARCHAR(255) NULL,
  components VARCHAR(255) NULL,
  description LONGTEXT NULL,
  concentration BOOLEAN NOT NULL DEFAULT FALSE,
  always_prepared BOOLEAN NOT NULL DEFAULT FALSE,
  prepared BOOLEAN NOT NULL DEFAULT FALSE,
  source VARCHAR(80) NULL,
  created_by BIGINT UNSIGNED NULL,
  legacy_key VARCHAR(140) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY ix_spells_detail (spellcasting_detail_id),
  CONSTRAINT fk_spells_detail FOREIGN KEY (spellcasting_detail_id) REFERENCES spellcasting_details(id) ON DELETE CASCADE,
  CONSTRAINT fk_spells_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
  CHECK (spell_level BETWEEN 0 AND 9)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE items (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  description LONGTEXT NOT NULL,
  resets_on ENUM('LONG_REST','SHORT_REST','MANUAL') NULL,
  charges INT NULL,
  charges_used INT NULL,
  contained_by BIGINT UNSIGNED NULL,
  is_container BOOLEAN NOT NULL DEFAULT FALSE,
  visibility ENUM('PRIVATE','ROOM','GLOBAL') NOT NULL DEFAULT 'PRIVATE',
  room_id BIGINT UNSIGNED NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY ix_items_visibility_room (visibility, room_id),
  CONSTRAINT fk_items_container FOREIGN KEY (contained_by) REFERENCES items(id) ON DELETE SET NULL,
  CONSTRAINT fk_items_room FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE,
  CONSTRAINT fk_items_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
  CHECK ((visibility = 'ROOM' AND room_id IS NOT NULL) OR (visibility <> 'ROOM' AND room_id IS NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE statblock_items (
  statblock_id BIGINT UNSIGNED NOT NULL,
  item_id BIGINT UNSIGNED NOT NULL,
  amount INT NOT NULL DEFAULT 1,
  location ENUM('CARRIED','BACKPACK') NOT NULL DEFAULT 'BACKPACK',
  usage_state JSON NOT NULL,
  PRIMARY KEY (statblock_id, item_id),
  CONSTRAINT fk_statblock_items_statblock FOREIGN KEY (statblock_id) REFERENCES statblocks(id) ON DELETE CASCADE,
  CONSTRAINT fk_statblock_items_item FOREIGN KEY (item_id) REFERENCES items(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE statblock_damage_traits (
  statblock_id BIGINT UNSIGNED NOT NULL,
  damage_type_id BIGINT UNSIGNED NOT NULL,
  trait ENUM('VULNERABILITY','RESISTANCE','IMMUNITY') NOT NULL,
  PRIMARY KEY (statblock_id, damage_type_id, trait),
  CONSTRAINT fk_damage_traits_statblock FOREIGN KEY (statblock_id) REFERENCES statblocks(id) ON DELETE CASCADE,
  CONSTRAINT fk_damage_traits_type FOREIGN KEY (damage_type_id) REFERENCES damage_types(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE statblock_condition_immunities (
  statblock_id BIGINT UNSIGNED NOT NULL,
  condition_id BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (statblock_id, condition_id),
  CONSTRAINT fk_condition_immunities_statblock FOREIGN KEY (statblock_id) REFERENCES statblocks(id) ON DELETE CASCADE,
  CONSTRAINT fk_condition_immunities_condition FOREIGN KEY (condition_id) REFERENCES conditions(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE scenes (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  room_id BIGINT UNSIGNED NOT NULL,
  name VARCHAR(255) NOT NULL,
  map_url VARCHAR(512) NULL,
  map_name VARCHAR(255) NULL,
  grid_size INT NOT NULL DEFAULT 50,
  grid_offset_x FLOAT NOT NULL DEFAULT 0,
  grid_offset_y FLOAT NOT NULL DEFAULT 0,
  grid_visible BOOLEAN NOT NULL DEFAULT FALSE,
  grid_color VARCHAR(32) NOT NULL DEFAULT '#3a2e25',
  snap_to_grid BOOLEAN NOT NULL DEFAULT TRUE,
  fit_tokens_to_grid BOOLEAN NOT NULL DEFAULT TRUE,
  time_of_day VARCHAR(32) NOT NULL DEFAULT 'morning',
  player_doodling_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  show_token_labels_to_players BOOLEAN NOT NULL DEFAULT TRUE,
  fog_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  fog_shapes JSON NOT NULL,
  doodle_paths JSON NOT NULL,
  doodle_corner_paths JSON NOT NULL,
  created_by BIGINT UNSIGNED NULL,
  legacy_key VARCHAR(140) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_scenes_room_legacy (room_id, legacy_key),
  UNIQUE KEY uq_scenes_room_id (room_id, id),
  CONSTRAINT fk_scenes_room FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE,
  CONSTRAINT fk_scenes_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE scene_entities (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  room_id BIGINT UNSIGNED NOT NULL,
  entity_type ENUM('STATBLOCK','ITEM') NOT NULL,
  statblock_id BIGINT UNSIGNED NULL,
  item_id BIGINT UNSIGNED NULL,
  legacy_key VARCHAR(140) NULL,
  x_position FLOAT NOT NULL DEFAULT 0,
  y_position FLOAT NOT NULL DEFAULT 0,
  size_scale FLOAT NOT NULL DEFAULT 1,
  size FLOAT NOT NULL DEFAULT 1,
  visible BOOLEAN NOT NULL DEFAULT TRUE,
  visible_to_players BOOLEAN NOT NULL DEFAULT TRUE,
  image VARCHAR(512) NULL,
  name_override VARCHAR(255) NULL,
  pronouns_override VARCHAR(255) NULL,
  presentation JSON NULL,
  entity_state JSON NOT NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_scene_entities_room_legacy (room_id, legacy_key),
  UNIQUE KEY uq_scene_entities_room_id (room_id, id),
  KEY ix_scene_entities_statblock (statblock_id),
  CONSTRAINT fk_scene_entities_room FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE,
  CONSTRAINT fk_scene_entities_statblock FOREIGN KEY (statblock_id) REFERENCES statblocks(id) ON DELETE SET NULL,
  CONSTRAINT fk_scene_entities_item FOREIGN KEY (item_id) REFERENCES items(id) ON DELETE SET NULL,
  CONSTRAINT fk_scene_entities_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE scene_scene_entities (
  room_id BIGINT UNSIGNED NOT NULL,
  scene_id BIGINT UNSIGNED NOT NULL,
  scene_entity_id BIGINT UNSIGNED NOT NULL,
  initiative INT NULL,
  ordering INT NOT NULL DEFAULT 0,
  PRIMARY KEY (scene_id, scene_entity_id),
  CONSTRAINT fk_scene_entities_link_room FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE,
  CONSTRAINT fk_scene_entities_link_scene FOREIGN KEY (room_id, scene_id) REFERENCES scenes(room_id, id) ON DELETE CASCADE,
  CONSTRAINT fk_scene_entities_link_entity FOREIGN KEY (room_id, scene_entity_id) REFERENCES scene_entities(room_id, id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE initiative_states (
  scene_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
  round_number INT NOT NULL DEFAULT 1,
  current_index INT NOT NULL DEFAULT -1,
  CONSTRAINT fk_initiative_state_scene FOREIGN KEY (scene_id) REFERENCES scenes(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE dice_rolls (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  room_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NULL,
  name_display VARCHAR(255) NULL,
  description VARCHAR(255) NULL,
  dice_expression VARCHAR(255) NOT NULL,
  raw_rolls JSON NOT NULL,
  result INT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY ix_dice_rolls_room_time (room_id, created_at),
  CONSTRAINT fk_dice_rolls_room FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE,
  CONSTRAINT fk_dice_rolls_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE room_files (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  room_id BIGINT UNSIGNED NOT NULL,
  file_path VARCHAR(512) NULL,
  name VARCHAR(255) NOT NULL,
  file_type ENUM('FOLDER','FILE') NOT NULL,
  mime_type VARCHAR(120) NULL,
  size_bytes BIGINT UNSIGNED NOT NULL DEFAULT 0,
  parent_id BIGINT UNSIGNED NULL,
  legacy_key VARCHAR(140) NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_room_files_room_legacy (room_id, legacy_key),
  KEY ix_room_files_parent (room_id, parent_id),
  CONSTRAINT fk_room_files_room FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE,
  CONSTRAINT fk_room_files_parent FOREIGN KEY (parent_id) REFERENCES room_files(id) ON DELETE SET NULL,
  CONSTRAINT fk_room_files_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE jukebox_songs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  room_id BIGINT UNSIGNED NOT NULL,
  title VARCHAR(255) NOT NULL,
  artist VARCHAR(255) NULL,
  url VARCHAR(512) NULL,
  ordering INT NOT NULL DEFAULT 0,
  created_by BIGINT UNSIGNED NULL,
  legacy_key VARCHAR(140) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_jukebox_room_legacy (room_id, legacy_key),
  KEY ix_jukebox_room_order (room_id, ordering),
  CONSTRAINT fk_jukebox_room FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE,
  CONSTRAINT fk_jukebox_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE rooms
  ADD CONSTRAINT fk_rooms_current_scene FOREIGN KEY (current_scene_id) REFERENCES scenes(id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_rooms_active_song FOREIGN KEY (active_jukebox_song_id) REFERENCES jukebox_songs(id) ON DELETE SET NULL;

CREATE TABLE puzzle_states (
  room_id BIGINT UNSIGNED NOT NULL,
  puzzle_key VARCHAR(255) NOT NULL,
  state JSON NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (room_id, puzzle_key),
  CONSTRAINT fk_puzzle_states_room FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE shop_stock (
  room_id BIGINT UNSIGNED NOT NULL,
  item_key VARCHAR(255) NOT NULL,
  stock_state JSON NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (room_id, item_key),
  CONSTRAINT fk_shop_stock_room FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE notifications (
  room_id BIGINT UNSIGNED NOT NULL,
  notification_key VARCHAR(140) NOT NULL,
  recipient_user_id BIGINT UNSIGNED NULL,
  notification_type ENUM('QUESTION','SAFETY') NOT NULL,
  payload JSON NOT NULL,
  created_at TIMESTAMP NOT NULL,
  expires_at TIMESTAMP NULL,
  PRIMARY KEY (room_id, notification_key),
  KEY ix_notifications_recipient (room_id, recipient_user_id, created_at),
  CONSTRAINT fk_notifications_room FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE,
  CONSTRAINT fk_notifications_recipient FOREIGN KEY (recipient_user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
