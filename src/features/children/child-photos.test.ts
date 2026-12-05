import { forgetChildPhotos, setChildPhoto } from '@/features/children/child-photos';

const mockDeleted: string[] = [];
jest.mock('expo-sqlite/kv-store', () => ({ __esModule: true, default: { getItemSync: () => null, setItemSync: () => {} } }));
jest.mock('@/features/records/photo', () => ({ deletePhoto: (name: string) => mockDeleted.push(name) }));

test('replacing or removing a photo deletes the old file, and only then', () => {
  setChildPhoto('a', 'one.jpg');
  setChildPhoto('a', 'one.jpg'); // unchanged
  expect(mockDeleted).toEqual([]);
  setChildPhoto('a', 'two.jpg');
  expect(mockDeleted).toEqual(['one.jpg']);
  setChildPhoto('a', null);
  expect(mockDeleted).toEqual(['one.jpg', 'two.jpg']);
  setChildPhoto('b', null); // never had one
  expect(mockDeleted).toEqual(['one.jpg', 'two.jpg']);
  setChildPhoto('b', 'three.jpg');
  forgetChildPhotos(); // account deletion removes the files itself
  setChildPhoto('b', 'four.jpg');
  expect(mockDeleted).toEqual(['one.jpg', 'two.jpg']);
});
