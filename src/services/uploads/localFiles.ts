/**
 * Thin wrapper over `expo-file-system` for the temporary files an upload
 * leaves in the app's cache (picked copies, converted JPEGs).
 *
 * @module services/uploads/localFiles
 */

import { File } from 'expo-file-system';

/**
 * Size of a local file in bytes.
 *
 * @param uri - `file://` URI.
 * @returns The size, or 0 when the file is missing or unreadable.
 */
export function localFileSize(uri: string): number {
  return new File(uri).size;
}

/**
 * Deletes a temporary local file. A file that is already gone, or one the app
 * may not delete (a `content://` URI), is not an error: the goal is only that
 * no copy of the document stays in the cache.
 *
 * @param uri - `file://` URI of the temporary copy.
 */
export function deleteLocalFile(uri: string): void {
  try {
    new File(uri).delete();
  } catch (err) {
    console.warn(JSON.stringify({ level: 'WARN', source: 'localFiles.deleteLocalFile', message: 'Could not delete a temporary file.', error: String(err) }));
  }
}
