/**
 * React Query hook for the identity-document status. The server is the only
 * record: reopening the app asks it again, nothing is kept on the device.
 *
 * @module features/identityDocument/api
 */

import { useQuery } from '@tanstack/react-query';

import { identityDocumentApi } from '@/services/api/endpoints';
import type { IdentityDocumentStatusResponse } from '@/types/api/IdentityDocument';

/** Query key of the caller's identity-document status. */
export const IDENTITY_DOCUMENT_QUERY_KEY = ['identityDocument', 'status'] as const;

/** `GET /profile/identity-document` — `none`, `pending` or `uploaded`. */
export function useIdentityDocumentStatusQuery() {
  return useQuery<IdentityDocumentStatusResponse, Error>({
    queryKey: IDENTITY_DOCUMENT_QUERY_KEY,
    queryFn: () => identityDocumentApi.getStatus(),
    // A cached answer must never unlock Continue: always ask the server.
    staleTime: 0,
    gcTime: 0,
  });
}
