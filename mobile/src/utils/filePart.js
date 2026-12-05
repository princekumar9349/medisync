import { File } from 'expo-file-system';

/**
 * A local file as a multipart field.
 *
 * Expo's fetch rejects React Native's `{ uri, name, type }` objects
 * ("Unsupported FormDataPart implementation"); it needs something with bytes().
 */
export function filePart(uri, name, type) {
  return { name, type, bytes: () => new File(uri).bytes() };
}
