import { APIRequestContext } from '@playwright/test';

export class RewardsClient {
  constructor(
    private readonly request: APIRequestContext,
    private readonly token: string
  ) {}

  private get authHeaders() {
    return { Authorization: `Bearer ${this.token}` };
  }

  async create(data: { title: string; pointsCost: number; description?: string; emoji?: string }) {
    return this.request.post('/api/mobile/rewards', {
      headers: this.authHeaders,
      data,
    });
  }

  async getAll() {
    return this.request.get('/api/mobile/rewards', {
      headers: this.authHeaders,
    });
  }

  async update(rewardId: string, data: { title?: string; pointsCost?: number }) {
    return this.request.put(`/api/mobile/rewards/${rewardId}`, {
      headers: this.authHeaders,
      data,
    });
  }

  async delete(rewardId: string) {
    return this.request.delete(`/api/mobile/rewards/${rewardId}`, {
      headers: this.authHeaders,
      data: {},
    });
  }
}
