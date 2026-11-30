-- Toddler trackers (R3): meal, potty and routine entries, and a child's routine checklist.
-- The entry model takes new types without a new table (architecture, entry model).

alter table public.entries drop constraint entries_type_check;
alter table public.entries add constraint entries_type_check check (type in (
  'breastfeed', 'bottle', 'pump', 'diaper', 'sleep', 'growth', 'vaccination', 'milestone', 'meal', 'potty', 'routine'
));

-- JSON text, as on the phone; the app validates it when reading.
alter table public.children add column routine text;
