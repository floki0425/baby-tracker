import { randomUUID } from 'expo-crypto';
import { Directory, File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';

// Photos are stored by file name only: the app's folder path on iOS changes between app updates.
const photos = () => new Directory(Paths.document, 'photos');

/**
 * Opens the system photo picker (no permission prompt on iOS 14+) and copies the chosen photo
 * into the app's own storage. Returns its stored name, or null if the parent cancelled.
 */
export async function pickPhoto(): Promise<string | null> {
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
  if (result.canceled) return null;
  const dir = photos();
  dir.create({ idempotent: true });
  const name = `${randomUUID()}.jpg`;
  await new File(result.assets[0].uri).copy(new File(dir, name));
  return name;
}

export const photoUri = (name: string) => new File(photos(), name).uri;

/** Every milestone photo on this phone, for account deletion. Best effort, like deletePhoto. */
export function deleteAllPhotos() {
  try {
    photos().delete();
  } catch {}
}

/** Best effort: a missing file is already gone. */
export function deletePhoto(name: string) {
  try {
    new File(photos(), name).delete();
  } catch {}
}
