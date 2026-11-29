import { migrate } from '@/db/migrations';

function fakeDb(version: number) {
  const executed: string[] = [];
  return {
    executed,
    getFirstAsync: async () => ({ user_version: version }),
    execAsync: async (sql: string) => void executed.push(sql),
    withTransactionAsync: async (task: () => Promise<void>) => task(),
  };
}

test('a fresh database runs every step and records the new version', async () => {
  const db = fakeDb(0);
  await migrate(db as never, ['step 1', 'step 2']);
  expect(db.executed).toEqual(['PRAGMA journal_mode = WAL', 'step 1', 'step 2', 'PRAGMA user_version = 2']);
});

test('an older database runs only the steps it is missing', async () => {
  const db = fakeDb(1);
  await migrate(db as never, ['step 1', 'step 2']);
  expect(db.executed).toEqual(['PRAGMA journal_mode = WAL', 'step 2', 'PRAGMA user_version = 2']);
});

test('an up-to-date database is left alone', async () => {
  const db = fakeDb(2);
  await migrate(db as never, ['step 1', 'step 2']);
  expect(db.executed).toEqual([]);
});
