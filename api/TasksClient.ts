import { APIRequestContext } from '@playwright/test';

export class TasksClient {
  constructor(
    private readonly request: APIRequestContext,
    private readonly token: string
  ) {}

  private get authHeaders() {
    return { Authorization: `Bearer ${this.token}` };
  }

  async create(data: { childId: string; title: string; points: number; emoji?: string; date?: string }) {
    return this.request.post('/api/mobile/tasks', {
      headers: this.authHeaders,
      data,
    });
  }

  async getList(params: { childId: string; date: string; includeCompleted?: boolean }) {
    return this.request.get('/api/mobile/tasks', {
      headers: this.authHeaders,
      params,
    });
  }

  async getById(taskId: string) {
    return this.request.get(`/api/mobile/tasks/${taskId}`, {
      headers: this.authHeaders,
    });
  }

  async update(taskId: string, data: { title?: string; points?: number }) {
    return this.request.put(`/api/mobile/tasks/${taskId}`, {
      headers: this.authHeaders,
      data,
    });
  }

  async complete(taskLogId: string, clientDate: string) {
    return this.request.post(`/api/mobile/tasks/${taskLogId}/complete`, {
      headers: this.authHeaders,
      data: { clientDate },
    });
  }

  async delete(taskId: string, date: string) {
    return this.request.delete(`/api/mobile/tasks/${taskId}`, {
      headers: this.authHeaders,
      params: { date },
      data: {}, // Fastify требует тело при Content-Type: application/json
    });
  }
}
