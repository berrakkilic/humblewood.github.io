ALTER TABLE character_classes
  ADD UNIQUE KEY uq_character_classes_room_name (room_id, name);

ALTER TABLE subclasses
  ADD UNIQUE KEY uq_subclasses_class_name (class_id, name);
