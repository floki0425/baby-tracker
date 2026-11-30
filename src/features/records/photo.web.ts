import * as ImagePicker from 'expo-image-picker';

// shortcut: on web the picked photo is kept as a data URI in the entry; fine for development, the app ships on iOS.
export async function pickPhoto(): Promise<string | null> {
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.5, base64: true });
  if (result.canceled) return null;
  const asset = result.assets[0];
  return asset.base64 ? `data:${asset.mimeType ?? 'image/jpeg'};base64,${asset.base64}` : asset.uri;
}

export const photoUri = (name: string) => name;

export function deletePhoto(_name: string) {}

export function deleteAllPhotos() {}
