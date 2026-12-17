import { APIRequestContext } from '@playwright/test';

export class FamilyClient {
  constructor(
    private readonly request: APIRequestContext,
    private readonly token: string
  ) {}

  private get authHeaders() {
    return { Authorization: `Bearer ${this.token}` };
  }

  async getChallenges() {
    return this.request.get('/api/mobile/challenges', {
      headers: this.authHeaders,
    });
  }

  async validatePromo(data: { code: string; tier: string; originalPrice: number; planDurationMonths: number }) {
    return this.request.post('/api/mobile/promo/validate', {
      headers: this.authHeaders,
      data,
    });
  }

  async getPromoByCode(code: string) {
    return this.request.get(`/api/mobile/promo/${code}`, {
      headers: this.authHeaders,
    });
  }

  async getInviteStatus() {
    return this.request.get('/api/mobile/family/invite/status', {
      headers: this.authHeaders,
    });
  }

  async getJoinRequests() {
    return this.request.get('/api/mobile/family/join-requests', {
      headers: this.authHeaders,
    });
  }

  async createInvite() {
    return this.request.post('/api/mobile/family/invite', {
      headers: this.authHeaders,
      data: {},
    });
  }

  async joinByCode(code: string) {
    return this.request.post('/api/mobile/family/join', {
      headers: this.authHeaders,
      data: { inviteCode: code, code },
    });
  }

  async approveJoinRequest(requestId: string) {
    return this.request.post(`/api/mobile/family/join-requests/${requestId}/approve`, {
      headers: this.authHeaders,
      data: {},
    });
  }
}
