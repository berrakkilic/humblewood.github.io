ALTER TABLE rooms
  ADD COLUMN active_room_file_id BIGINT UNSIGNED NULL,
  ADD CONSTRAINT fk_rooms_active_file FOREIGN KEY (active_room_file_id) REFERENCES room_files(id) ON DELETE SET NULL;
