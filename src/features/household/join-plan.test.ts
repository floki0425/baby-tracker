import { cleanInviteCode, defaultChoices, inviteError, isInviteCode, rehome, slotsLeft } from '@/features/household/join-plan';

test('same-name children merge; others become separate while a slot is free', () => {
  const theirs = [{ id: 'ava', name: 'Ava' }];
  expect(defaultChoices([{ id: 'a1', name: ' ava ' }, { id: 'b1', name: 'Ben' }], theirs)).toEqual({
    a1: { kind: 'merge', into: 'ava' },
    b1: { kind: 'separate' },
  });
});

test('with no slot left, an unmatched child merges into their first child', () => {
  const theirs = [{ id: 'ava', name: 'Ava' }, { id: 'ben', name: 'Ben' }];
  expect(defaultChoices([{ id: 'c1', name: 'Cal' }], theirs)).toEqual({ c1: { kind: 'merge', into: 'ava' } });
  expect(slotsLeft(theirs, {})).toBe(0);
  expect(defaultChoices([{ id: 'c1', name: 'Cal' }], [])).toEqual({ c1: { kind: 'separate' } });
  // A logger can't add a child, and a view-only caregiver brings nothing (caregiver roles, R2).
  expect(defaultChoices([{ id: 'c1', name: 'Cal' }], theirs, 'logger')).toEqual({ c1: { kind: 'merge', into: 'ava' } });
  expect(defaultChoices([{ id: 'c1', name: 'Cal' }], [], 'logger')).toEqual({ c1: { kind: 'leave' } });
  expect(defaultChoices([{ id: 'a1', name: 'Ava' }], theirs, 'viewer')).toEqual({ a1: { kind: 'leave' } });
});

let n = 0;
const ctx = { household: 'H2', member: 'M2', now: 999, newId: () => `new${n++}` };
const base = { household_id: 'H1', updated_at: 1, updated_by: 'M1', deleted_at: null, dirty: 0 };

test('merging moves every log to the household child and leaves no duplicate child (OB-8)', () => {
  n = 0;
  const data = {
    children: [{ ...base, id: 'a1', name: 'Ava' }],
    entries: [
      { ...base, id: 'e1', child_id: 'a1', type: 'diaper', created_by: 'M1', details: '{"kind":"wet"}' },
      { ...base, id: 'e2', child_id: 'a1', type: 'diaper', created_by: 'M1', details: '{}', deleted_at: 5 },
    ],
    stash: [],
  };
  const out = rehome(data, { a1: { kind: 'merge', into: 'ava' } }, ctx);
  expect(out.children).toEqual([]);
  expect(out.entries).toEqual([
    { ...base, id: 'new0', child_id: 'ava', type: 'diaper', created_by: 'M2', details: '{"kind":"wet"}', household_id: 'H2', updated_at: 999, updated_by: 'M2', dirty: 1 },
  ]);
});

test('a separate child and the whole stash come across with new ids and links kept', () => {
  n = 0;
  const data = {
    children: [{ ...base, id: 'b1', name: 'Ben' }, { ...base, id: 'c1', name: 'Cal' }],
    entries: [
      { ...base, id: 'p1', child_id: 'b1', type: 'pump', created_by: 'M1', details: '{"totalMl":120}' },
      { ...base, id: 'k1', child_id: 'b1', type: 'bottle', created_by: 'M1', details: '{"amountMl":60,"stashItemId":"s1"}' },
      { ...base, id: 'x1', child_id: 'c1', type: 'diaper', created_by: 'M1', details: '{}' },
    ],
    stash: [{ ...base, id: 's1', volume_ml: 60, source_entry_id: 'p1' }],
  };
  const out = rehome(data, { b1: { kind: 'separate' }, c1: { kind: 'leave' } }, ctx);
  const ben = out.children[0];
  expect(ben).toMatchObject({ name: 'Ben', household_id: 'H2', dirty: 1 });
  expect(out.entries.map((e) => e.child_id)).toEqual([ben.id, ben.id]); // Cal's diaper stays behind
  const pump = out.entries.find((e) => e.type === 'pump')!;
  const bottle = out.entries.find((e) => e.type === 'bottle')!;
  expect(out.stash[0]).toMatchObject({ household_id: 'H2', source_entry_id: pump.id });
  expect(JSON.parse(String(bottle.details)).stashItemId).toBe(out.stash[0].id);
});

test('invite codes are cleaned and server refusals are worded', () => {
  expect(cleanInviteCode('ab3 k-9q')).toBe('AB3K9Q');
  expect(isInviteCode('ab3k9q')).toBe(true);
  expect(isInviteCode('ab3k9')).toBe(false);
  expect(inviteError('BT_INVITE_EXPIRED: this invite has expired')).toMatch(/expired/);
  expect(inviteError('BT_INVITE_TOO_MANY: too many wrong codes')).toMatch(/an hour/);
  expect(inviteError('fetch failed')).toMatch(/connection/);
});
