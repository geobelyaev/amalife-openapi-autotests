import { APIRequestContext } from '@playwright/test';

export class ChildrenClient {
  constructor(
    private readonly request: APIRequestContext,
    private readonly token: string
  ) {}

  private get authHeaders() {
    return { Authorization: `Bearer ${this.token}` };
  }

  async create(data: { name: string; age: number }) {
    return this.request.post('/api/mobile/children', {
      headers: this.authHeaders,
      data,
    });
  }

  async getAll() {
    return this.request.get('/api/mobile/children', {
      headers: this.authHeaders,
    });
  }
}
