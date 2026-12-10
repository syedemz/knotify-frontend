/**
 * Tests for `profileApi.deleteAccount` — DELETE /profile/me with a soft-delete body.
 */

const mockRequest = jest.fn();
jest.mock('@/services/api/httpClient', () => ({
  request: (...a: unknown[]) => mockRequest(...a),
}));

import { profileApi } from '@/services/api/endpoints';

describe('profileApi.deleteAccount', () => {
  it('given a call, then it sends DELETE /profile/me with purge_immediately false and returns the execution arn', async () => {
    mockRequest.mockResolvedValue({ executionArn: 'arn:1' });

    await expect(profileApi.deleteAccount()).resolves.toEqual({ executionArn: 'arn:1' });
    expect(mockRequest).toHaveBeenCalledWith({
      method: 'DELETE',
      path: '/profile/me',
      body: { purge_immediately: false },
    });
  });
});
