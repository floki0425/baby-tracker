import { File, Paths } from 'expo-file-system';
import type { SQLiteDatabase } from 'expo-sqlite';
import * as Print from 'expo-print';
import { Platform, Share } from 'react-native';

import { rowToEntry, type EntryRow } from '@/db/repositories/entries';
import { toCsv } from '@/features/export/csv';
import { toDateKey } from '@/lib/time';
import type { Format } from '@/lib/units';

/**
 * Every log of every child, archived ones included (AC-15), as a CSV file in the share sheet.
 * Left caregivers keep their name on the logs they made.
 */
export async function shareCsv(db: SQLiteDatabase, fmt: Format) {
  const rows = await db.getAllAsync<EntryRow & { child_name: string; by_name: string | null }>(
    `SELECT e.*, c.name AS child_name, m.display_name AS by_name
     FROM entries e
     JOIN children c ON c.id = e.child_id
     LEFT JOIN household_members m ON m.id = e.created_by
     WHERE e.deleted_at IS NULL AND c.deleted_at IS NULL
     ORDER BY c.birth_date, c.name, e.started_at`,
  );
  const csv = toCsv(
    rows.map((r) => ({ entry: rowToEntry(r), child: r.child_name, loggedBy: r.by_name })),
    fmt,
  );
  // shortcut: Share with a file url works on iOS only; add expo-sharing for the Android release (item 30).
  const file = new File(Paths.cache, `BabyTrack ${toDateKey(new Date())}.csv`);
  file.create({ overwrite: true });
  file.write(csv);
  await Share.share({ url: file.uri });
}

/**
 * An HTML report as a PDF in the share sheet, so a parent can AirDrop, mail or print it for the
 * doctor. On web the browser's print dialog does the same job.
 */
export async function sharePdf(html: string, fileName: string) {
  if (Platform.OS === 'web') return Print.printAsync({ html });
  const { uri } = await Print.printToFileAsync({ html });
  const file = new File(Paths.cache, fileName); // a readable name instead of the random one
  file.create({ overwrite: true });
  await new File(uri).copy(file);
  await Share.share({ url: file.uri });
}
