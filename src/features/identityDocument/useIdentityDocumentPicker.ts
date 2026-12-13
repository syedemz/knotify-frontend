/**
 * Picks an identity document (photo from camera or library, or a PDF), checks
 * it, uploads it and tells the screen where it is.
 *
 * Holds only the file that is in flight (and its temporary copies): once the
 * server has accepted the document every copy is deleted and the screen reads
 * the status from the server again. Nothing is written to the draft or to
 * device storage.
 *
 * @module features/identityDocument/useIdentityDocumentPicker
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { useQueryClient } from '@tanstack/react-query';

import {
  discardDocument,
  DocumentUploadError,
  prepareDocument,
  uploadPreparedDocument,
  type DocumentSource,
  type DocumentUploadErrorCode,
  type DocumentUploadPhase,
  type PreparedDocument,
} from '@/services/uploads/documentUpload';
import { requestCameraPermission, requestMediaLibraryPermission } from '@/services/permissions';
import { IDENTITY_DOCUMENT_QUERY_KEY } from './api';

/** Where the picked document is. */
export type DocumentUploadState =
  | { readonly kind: 'idle' }
  | { readonly kind: 'preparing' }
  | { readonly kind: 'uploading'; readonly phase: DocumentUploadPhase; readonly document: PreparedDocument }
  | { readonly kind: 'failed'; readonly code: DocumentUploadErrorCode; readonly document: PreparedDocument | null }
  | { readonly kind: 'done'; readonly displayName: string | null };

/** How a document is chosen. */
export type DocumentChoice = 'camera' | 'library' | 'pdf';

/** What {@link useIdentityDocumentPicker} gives the screen. */
export interface IdentityDocumentPicker {
  readonly state: DocumentUploadState;
  /** True once the user refused camera or library access. */
  readonly permissionDenied: boolean;
  /** Opens the camera, the library or the PDF picker and uploads what is chosen. */
  readonly choose: (choice: DocumentChoice) => Promise<void>;
  /** Uploads the failed document again (a failed pick or check needs `choose`). */
  readonly retry: () => Promise<void>;
  /** Forgets the local result and deletes the temporary copies. */
  readonly reset: () => void;
}

const IMAGE_PICKER_OPTIONS: ImagePicker.ImagePickerOptions = {
  mediaTypes: 'images' as ImagePicker.MediaType,
  allowsEditing: false,
  quality: 1,
};

async function pickSource(choice: DocumentChoice): Promise<DocumentSource | null | 'denied'> {
  if (choice === 'pdf') {
    const result = await DocumentPicker.getDocumentAsync({
      type: 'application/pdf',
      copyToCacheDirectory: true,
      multiple: false,
    });
    const asset = result.canceled ? undefined : result.assets[0];
    if (asset === undefined) return null;
    return { kind: 'pdf', uri: asset.uri, name: asset.name, sizeBytes: asset.size, mimeType: asset.mimeType };
  }

  const permission = choice === 'camera' ? await requestCameraPermission() : await requestMediaLibraryPermission();
  if (permission !== 'granted') return permission === 'denied' ? 'denied' : null;

  const result =
    choice === 'camera'
      ? await ImagePicker.launchCameraAsync(IMAGE_PICKER_OPTIONS)
      : await ImagePicker.launchImageLibraryAsync(IMAGE_PICKER_OPTIONS);
  const asset = result.canceled ? undefined : result.assets[0];
  return asset === undefined ? null : { kind: 'image', uri: asset.uri };
}

/** See module docs. */
export function useIdentityDocumentPicker(): IdentityDocumentPicker {
  const queryClient = useQueryClient();
  const [state, setState] = useState<DocumentUploadState>({ kind: 'idle' });
  const [permissionDenied, setPermissionDenied] = useState(false);
  const inFlight = useRef<PreparedDocument | null>(null);

  const release = useCallback((): void => {
    if (inFlight.current !== null) {
      discardDocument(inFlight.current);
      inFlight.current = null;
    }
  }, []);

  useEffect(() => release, [release]);

  const upload = useCallback(
    async (document: PreparedDocument): Promise<void> => {
      setState({ kind: 'uploading', phase: 'uploading', document });
      try {
        await uploadPreparedDocument(document, (phase) =>
          setState({ kind: 'uploading', phase, document }),
        );
      } catch (err) {
        const code: DocumentUploadErrorCode = err instanceof DocumentUploadError ? err.code : 'network';
        if (code === 'invalid_document' || code === 'too_large' || code === 'upload_missing') {
          // The server has dropped this file: only a new choice can fix it.
          release();
          setState({ kind: 'failed', code, document: null });
        } else {
          setState({ kind: 'failed', code, document });
        }
        return;
      }
      // Accepted: no copy of the document stays on the phone, so there is no
      // preview; the screen shows the file name (PDF) or a plain confirmation.
      release();
      setState({ kind: 'done', displayName: document.displayName });
      await queryClient.invalidateQueries({ queryKey: IDENTITY_DOCUMENT_QUERY_KEY });
    },
    [queryClient, release],
  );

  const choose = useCallback(
    async (choice: DocumentChoice): Promise<void> => {
      setPermissionDenied(false);
      let source: DocumentSource | null | 'denied';
      try {
        source = await pickSource(choice);
      } catch {
        setState({ kind: 'failed', code: 'conversion_failed', document: null });
        return;
      }
      if (source === 'denied') {
        setPermissionDenied(true);
        return;
      }
      if (source === null) return;

      release();
      setState({ kind: 'preparing' });
      let document: PreparedDocument;
      try {
        document = await prepareDocument(source);
      } catch (err) {
        const code: DocumentUploadErrorCode = err instanceof DocumentUploadError ? err.code : 'conversion_failed';
        setState({ kind: 'failed', code, document: null });
        return;
      }
      inFlight.current = document;
      await upload(document);
    },
    [release, upload],
  );

  const retry = useCallback(async (): Promise<void> => {
    if (state.kind !== 'failed' || state.document === null) return;
    await upload(state.document);
  }, [state, upload]);

  const reset = useCallback((): void => {
    release();
    setState({ kind: 'idle' });
  }, [release]);

  return { state, permissionDenied, choose, retry, reset };
}
